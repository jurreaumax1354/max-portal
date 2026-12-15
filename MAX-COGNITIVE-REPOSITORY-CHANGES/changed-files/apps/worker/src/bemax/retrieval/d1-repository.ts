import { validateTurnReceipt } from "../conversation/turn.js";
import { statements } from "../memory-consolidation/extractor.js";
import { memoryFinding } from "../evidence/qualification.js";
import type { MemoryNode, MemoryNodeType } from "../memory-graph/types.js";
import type { MemoryRepository } from "./repository.js";

interface MemoryRow {
  id: string;
  owner_id: string;
  type: MemoryNodeType;
  label: string;
  content: string;
  created_at: string;
  metadata: string | null;
}

// Read the receipt and its durable siblings in the same snapshot as the scoped node.
// Only the selected node may be returned; sibling data is used for integrity checks only.
function canonicalSource(node: MemoryNode, source: string | null): boolean {
  if (!source) return false;
  try {
    const { text, request, reply, siblings } = JSON.parse(source);
    const receipt = JSON.parse(reply);
    if (!statements(text).includes(node.content) || !Array.isArray(receipt?.memoriesCreated) ||
        !receipt.memoriesCreated.includes(node.id)) return false;
    // Historical singleton quotations predate both request metadata and alias maps.
    if (request === null) return Object.keys(receipt).length === 1 && receipt.memoriesCreated.length === 1;
    const { webSearch } = JSON.parse(request);
    if (typeof webSearch !== "boolean") return false;
    const expected = validateTurnReceipt(receipt, node.ownerId, String(node.metadata?.conversationId),
      (node.metadata?.sourceMessageIds as string[])[0]!, text, node.createdAt, webSearch);
    return expected.memories.every((memory, i) => {
      const stored = siblings[receipt.memoriesCreated[i]];
      return stored?.type === memory.type && stored.content === memory.summary;
    });
  } catch {
    return false;
  }
}

/** Owner-scoped D1 implementation of the memory retrieval contract. */
export class D1MemoryRepository implements MemoryRepository {
  constructor(private readonly db: D1Database) {}

  /** Bounded scope snapshot. Never qualify a partial set as complete. */
  async evidence(owner: string, project: string | null, now: number) {
    const rows = await this.db
      .prepare(
        `WITH scoped AS (
      SELECT n.*,CASE WHEN json_valid(metadata) THEN metadata ELSE '{}' END AS meta
      FROM bemax_memory_nodes n WHERE owner_id=?1
    ), eligible AS (
      SELECT * FROM scoped n WHERE coalesce(json_extract(meta,'$.projectId'),json_extract(meta,'$.project')) IS ?2
        AND (json_extract(meta,'$.project') IS NULL OR json_extract(meta,'$.project') IS ?2)
        AND (?2 IS NULL OR EXISTS (SELECT 1 FROM orchestration_projects p WHERE p.id=?2 AND p.actor=?1))
        AND (json_extract(meta,'$.conversationId') IS NULL OR EXISTS (
          SELECT 1 FROM bemax_conversations c WHERE c.owner_id=?1 AND c.id=json_extract(meta,'$.conversationId')
          AND ((?2 IS NULL AND NOT EXISTS (SELECT 1 FROM bemax_conversation_projects l WHERE l.conversation_id=c.id))
            OR EXISTS (SELECT 1 FROM bemax_conversation_projects l WHERE l.conversation_id=c.id AND l.project_id=?2))))
    ), hidden AS (
      SELECT meta FROM scoped WHERE id NOT IN (SELECT id FROM eligible)
    ) SELECT n.id,n.owner_id,n.type,n.label,n.content,n.created_at,n.metadata,
      (SELECT json_object('text',u.content,'request',u.metadata,'reply',a.metadata,'siblings',(
        SELECT json_group_object(m.id,json_object('type',m.type,'content',m.content))
        FROM json_each(CASE WHEN json_valid(a.metadata) THEN a.metadata END,'$.memoriesCreated') ids
        JOIN bemax_memory_nodes m ON m.id=ids.value AND m.owner_id=n.owner_id AND m.created_at=a.created_at
        WHERE json_valid(m.metadata) AND json_extract(m.metadata,'$.conversationId')=u.conversation_id
          AND json_extract(m.metadata,'$.source')='conversation-consolidation'
          AND json_array_length(m.metadata,'$.sourceMessageIds')=1
          AND json_extract(m.metadata,'$.sourceMessageIds[0]')=u.id))
        FROM bemax_messages u JOIN bemax_messages a ON a.conversation_id=u.conversation_id AND a.id='reply-'||u.id
        WHERE u.conversation_id=json_extract(n.meta,'$.conversationId') AND u.id=json_extract(n.meta,'$.sourceMessageIds[0]')
        AND json_extract(n.meta,'$.source')='conversation-consolidation' AND u.role='user' AND a.role='assistant'
        AND u.created_at<=n.created_at AND a.created_at=n.created_at
        AND json_array_length(n.meta,'$.sourceMessageIds')=1
      ) AS turn_source,
      EXISTS (SELECT 1 FROM bemax_memory_edges e WHERE e.owner_id=?1 AND e.target_id=n.id
        AND e.relation IN ('corrects','supersedes') AND NOT EXISTS (SELECT 1 FROM eligible x WHERE x.id=e.source_id))
      OR EXISTS (SELECT 1 FROM bemax_memory_edges e WHERE e.owner_id=?1 AND e.source_id=n.id
        AND e.relation IN ('corrects','supersedes') AND NOT EXISTS (SELECT 1 FROM eligible x WHERE x.id=e.target_id))
      OR n.id IN (SELECT json_extract(meta,'$.corrects') FROM hidden
        UNION ALL SELECT json_extract(meta,'$.supersedes') FROM hidden) AS hidden_correction,
      (SELECT json_group_array(e.source_id) FROM bemax_memory_edges e JOIN eligible newer ON newer.id=e.source_id
        WHERE e.owner_id=?1 AND e.target_id=n.id AND e.relation IN ('corrects','supersedes')) AS corrections
      FROM eligible n ORDER BY n.created_at DESC,n.id LIMIT 201`,
      )
      .bind(owner, project)
      .all<MemoryRow & { turn_source: string | null; hidden_correction: number; corrections: string }>();
    if (rows.results.length > 200) throw new Error("Evidence scope exceeds the safe evaluation window");
    const nodes = rows.results.map((row) => this.toNode(row));
    const ids = new Set(nodes.map((n) => n.id));
    const replaced = new Map<string, string[]>();
    for (const node of nodes) {
      for (const target of [node.metadata?.supersedes, node.metadata?.corrects]) {
        if (typeof target === "string") replaced.set(target, [...(replaced.get(target) ?? []), node.id]);
      }
    }
    return nodes.map((node, i) => {
      const replacements = new Set<string>(JSON.parse(rows.results[i]!.corrections));
      for (const id of replaced.get(node.id) ?? []) replacements.add(id);
      const successor = node.metadata?.supersededBy;
      if (typeof successor === "string" && ids.has(successor)) replacements.add(successor);
      const row = rows.results[i]!;
      const canonical = canonicalSource(node, row.turn_source);
      const finding = memoryFinding(node, canonical, [...replacements].sort(), now);
      const links = [node.metadata?.supersedes, node.metadata?.corrects, successor];
      if (
        // Preserve retirement across scope changes without returning private successor IDs.
        row.hidden_correction ||
        links.some(
          (target) =>
            target !== undefined && (typeof target !== "string" || !ids.has(target) || target === node.id),
        )
      ) {
        finding.evidence.status = "unavailable";
        finding.evidence.reason = "Correction target is outside the accessible scope";
      }
      return finding;
    });
  }

  async search(query: string, ownerId: string, limit = 50): Promise<MemoryNode[]> {
    const normalized = query.trim().slice(0, 200);
    if (!normalized) return [];
    const boundedLimit = Math.max(1, Math.min(Math.floor(limit), 100));
    const result = await this.db
      .prepare(
        "SELECT id, owner_id, type, label, content, created_at, metadata FROM bemax_memory_nodes WHERE owner_id = ? AND (instr(lower(label), lower(?)) > 0 OR instr(lower(content), lower(?)) > 0) ORDER BY created_at DESC LIMIT ?",
      )
      .bind(ownerId, normalized, normalized, boundedLimit)
      .all<MemoryRow>();
    return (result.results ?? []).map((row) => this.toNode(row));
  }

  async getById(id: string, ownerId: string): Promise<MemoryNode | null> {
    const row = await this.db
      .prepare(
        "SELECT id, owner_id, type, label, content, created_at, metadata FROM bemax_memory_nodes WHERE id = ? AND owner_id = ?",
      )
      .bind(id, ownerId)
      .first<MemoryRow>();
    return row ? this.toNode(row) : null;
  }

  async save(memory: MemoryNode): Promise<void> {
    const metadata = JSON.stringify({
      ...(memory.metadata ?? {}),
      confidence: memory.metadata?.confidence ?? 0.5,
    });
    await this.db
      .prepare(
        "INSERT INTO bemax_memory_nodes (id, owner_id, type, label, content, created_at, metadata) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING",
      )
      .bind(
        memory.id,
        memory.ownerId,
        memory.type,
        memory.label.slice(0, 200),
        memory.content.slice(0, 100_000),
        memory.createdAt,
        metadata,
      )
      .run();
  }

  private toNode(row: MemoryRow): MemoryNode {
    return {
      id: row.id,
      ownerId: row.owner_id,
      type: row.type,
      label: row.label,
      content: row.content,
      createdAt: row.created_at,
      metadata: row.metadata ? (JSON.parse(row.metadata) as Record<string, unknown>) : undefined,
    };
  }
}
