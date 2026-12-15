import { publicWebUrl } from "../../../../../services/security/public-web-url.js";
import { liveWriter, SessionEnded } from "../../session-write.js";
import { MemoryGraph } from "../memory-graph/graph.js";
import { MemoryConsolidator } from "../memory-consolidation/consolidator.js";
import type { BemaxResponse } from "../runtime/runtime.js";
import { ConversationRepository } from "./repository.js";

export class TurnConflict extends Error {}

export async function chatTurnId(owner: string, conversation: string, key: string | null): Promise<string> {
  if (key === null) return crypto.randomUUID();
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([owner, conversation, key])));
  return "chat-" + Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

type Receipt = Omit<BemaxResponse, "response"> & { memoriesCreated: string[]; memoryIdMap: Record<string, string> };

function aliasCounts(mapping: Record<string, string>) {
  const counts = new Map<string, number>();
  for (const id of Object.values(mapping)) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

function nonempty(value: unknown): value is string {
  return typeof value === "string" && !!value.trim();
}

// Multiple extracted candidates can consolidate to one node, but the set of
// durable targets must agree in both directions before a reply can be reused.
function consistentReceipt(receipt: Receipt, webSearch: boolean): boolean {
  if (!Array.isArray(receipt.memoriesUsed) || !receipt.memoriesUsed.every(nonempty) ||
      !Number.isFinite(receipt.confidence) || receipt.confidence < 0 || receipt.confidence > 1) return false;
  if (receipt.webSources !== undefined && (!webSearch || !Array.isArray(receipt.webSources) ||
      !receipt.webSources.every(source => source && nonempty(source.id) && nonempty(source.title) &&
        typeof source.snippet === "string" && publicWebUrl(source.url)))) return false;
  const { memoriesCreated, memoryIdMap } = receipt;
  if (!Array.isArray(memoriesCreated) || !memoryIdMap || typeof memoryIdMap !== "object" || Array.isArray(memoryIdMap)) return false;
  if (!Object.keys(memoryIdMap).every(nonempty)) return false;
  const targets = new Set(Object.values(memoryIdMap));
  return new Set(memoriesCreated).size === memoriesCreated.length && targets.size === memoriesCreated.length &&
    memoriesCreated.every(id => nonempty(id) && targets.has(id));
}

// Both replay and evidence reads must account for every retained statement, including duplicates.
export function validateTurnReceipt(receipt: Receipt, owner: string, conversationId: string, id: string,
  content: string, timestamp: string, webSearch: boolean) {
  if (!consistentReceipt(receipt, webSearch)) throw new TurnConflict("Saved turn receipt is incomplete");
  const expected = new MemoryConsolidator(owner).consolidate([{ id, conversationId, role: "user", content, timestamp }]);
  // Candidate IDs are ephemeral. Compare alias counts per retained statement,
  // so removing a target and its aliases together cannot hide a partial receipt.
  const retained = aliasCounts(expected.candidateToRetained);
  const targets = aliasCounts(receipt.memoryIdMap);
  const { memoriesCreated } = receipt;
  if (expected.memories.length !== memoriesCreated.length || expected.memories.some((memory, i) =>
    retained.get(memory.id) !== targets.get(memoriesCreated[i]!))) {
    throw new TurnConflict("Saved turn receipt is incomplete");
  }
  return expected;
}

/** A user message is the turn anchor; its assistant message records the committed receipt. */
export class ChatTurn {
  constructor(private readonly db: D1Database, private readonly owner: string,
    private readonly conversation: string, private readonly id: string, private readonly session: string | null,
    private readonly message: string, private readonly webSearch: boolean) {}

  private get replyId() { return `reply-${this.id}`; }

  private async state() {
    const row = await this.db.prepare(`SELECT ${liveWriter} AS live, u.content, u.metadata,
      a.content AS reply, a.metadata AS receipt, a.created_at AS completedAt
      FROM bemax_conversations c
      LEFT JOIN bemax_messages u ON u.conversation_id=c.id AND u.id=? AND u.role='user'
      LEFT JOIN bemax_messages a ON a.conversation_id=c.id AND a.id=? AND a.role='assistant'
      WHERE c.id=? AND c.owner_id=?`)
      .bind(this.session, this.session, this.owner, this.id, this.replyId, this.conversation, this.owner)
      .first<{ live: number; content: string | null; metadata: string | null; reply: string | null; receipt: string | null; completedAt: string | null }>();
    if (!row?.live) throw new SessionEnded();
    if (row.content !== null && (row.content !== this.message || JSON.parse(row.metadata ?? "{}").webSearch !== this.webSearch)) {
      throw new TurnConflict("Idempotency key already used for different chat input");
    }
    return row;
  }

  private consolidate(timestamp: string) {
    return new MemoryConsolidator(this.owner).consolidate([{
      id: this.id, conversationId: this.conversation, role: "user", content: this.message, timestamp,
    }]);
  }

  async replay(): Promise<BemaxResponse | null> {
    const row = await this.state();
    if (row.reply === null) return null;
    let receipt: Receipt | null;
    try {
      receipt = JSON.parse(row.receipt ?? "null");
    } catch {
      throw new TurnConflict("Saved turn receipt is incomplete");
    }
    if (!receipt || row.content === null || !row.completedAt) {
      throw new TurnConflict("Saved turn receipt is incomplete");
    }
    const expected = validateTurnReceipt(receipt, this.owner, this.conversation, this.id, this.message, row.completedAt, this.webSearch);
    const graph = new MemoryGraph(this.db);
    if (!await graph.hasTurnNodes(receipt.memoriesCreated, this.owner, this.conversation, this.id, expected.memories)) {
      throw new TurnConflict("Saved turn references missing memory");
    }
    const current = await this.state(); // Recheck authority and the same saved reply after reading nodes.
    if (current.content === null || current.reply !== row.reply || current.receipt !== row.receipt || current.completedAt !== row.completedAt) {
      throw new TurnConflict("Saved turn changed during replay");
    }
    return { ...receipt, response: row.reply };
  }

  async begin(): Promise<void> {
    if ((await this.state()).content !== null) return;
    try {
      await new ConversationRepository(this.db).append({
        conversationId: this.conversation, ownerId: this.owner, role: "user",
        content: this.message, metadata: { webSearch: this.webSearch },
      }, this.session, this.id);
    } catch (error) {
      // An overlapping request may have inserted the same user message.
      if ((await this.state()).content === null) throw error;
    }
  }

  async complete(result: BemaxResponse): Promise<BemaxResponse> {
    const timestamp = new Date().toISOString();
    const response = result.response.trim();
    if (!response || response.length > 100_000) throw new Error("Invalid assistant message");
    const candidates = this.consolidate(timestamp);
    const nodes = candidates.memories.map((memory) => ({
      id: crypto.randomUUID(), ownerId: this.owner, type: memory.type, label: memory.title, content: memory.summary,
      createdAt: timestamp, metadata: { confidence: memory.confidence, source: "conversation-consolidation",
        conversationId: this.conversation, sourceMessageIds: memory.sourceMessageIds ?? [] },
    }));
    const canonicalIds = new Map(candidates.memories.map((memory, i) => [memory.id, nodes[i]!.id]));
    const receipt: Receipt = {
      confidence: result.confidence, memoriesUsed: result.memoriesUsed, memoriesCreated: nodes.map((node) => node.id),
      memoryIdMap: Object.fromEntries(Object.entries(candidates.candidateToRetained).map(([candidate, retained]) =>
        [candidate, canonicalIds.get(retained)!])),
      ...(result.webSources ? { webSources: result.webSources } : {}),
    };

    if (!consistentReceipt(receipt, this.webSearch)) throw new TurnConflict("Invalid turn attribution");
    const graph = new MemoryGraph(this.db);
    try {
      const [write] = await this.db.batch([
        this.db.prepare(`INSERT INTO bemax_messages (id, conversation_id, role, content, created_at, metadata)
          SELECT ?, c.id, 'assistant', ?, ?, ? FROM bemax_conversations c
          JOIN bemax_messages u ON u.conversation_id=c.id AND u.id=? AND u.role='user' AND u.content=?
          WHERE c.id=? AND c.owner_id=? AND ${liveWriter}`)
          .bind(this.replyId, response, timestamp, JSON.stringify(receipt), this.id, this.message,
            this.conversation, this.owner, this.session, this.session, this.owner),
        ...(nodes.length ? [graph.insertTurnNodesAfterReply(nodes)] : []),
        this.db.prepare("UPDATE bemax_conversations SET updated_at=MAX(updated_at, ?) WHERE id=? AND owner_id=? AND changes()>0")
          .bind(timestamp, this.conversation, this.owner),
      ]);
      if (!write?.meta.changes) throw new SessionEnded();
    } catch (error) {
      if (error instanceof SessionEnded) throw error;
      // If a competing request committed first (or the commit acknowledgement was lost),
      // return only the saved receipt, never this attempt's uncommitted candidates.
      const saved = await this.replay();
      if (saved) return saved;
      throw new Error("Unable to persist chat turn", { cause: error });
    }
    return { response, ...receipt };
  }
}
