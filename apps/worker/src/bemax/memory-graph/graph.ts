import { liveWriter, SessionEnded } from "../../session-write.js";
import type { MemoryEdge, MemoryNode, MemoryNodeType } from "./types.js";

interface NodeRow { id: string; owner_id: string; type: MemoryNodeType; label: string; content: string; created_at: string; metadata: string | null }
interface EdgeRow { id: string; owner_id: string; source_id: string; target_id: string; relation: string; created_at: string }

/** Persistence adapter for tenant/owner-scoped organizational memory. */
export class MemoryGraph {
  constructor(private readonly db: D1Database) {}

  async addNode(input: Omit<MemoryNode, "id" | "createdAt">, sessionId: string | null = null): Promise<MemoryNode> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const write = await this.db.prepare(`INSERT INTO bemax_memory_nodes (id, owner_id, type, label, content, created_at, metadata) SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${liveWriter}`)
      .bind(id, input.ownerId, input.type, input.label.slice(0, 200), input.content.slice(0, 100_000), createdAt,
        input.metadata === undefined ? null : JSON.stringify(input.metadata), sessionId, sessionId, input.ownerId).run();
    if (!write.meta.changes) throw new SessionEnded();
    return { ...input, id, createdAt };
  }

  /** Use immediately after the guarded reply insert in the same transactional batch. */
  insertTurnNodesAfterReply(nodes: MemoryNode[]): D1PreparedStatement {
    return this.db.prepare(`INSERT INTO bemax_memory_nodes (id, owner_id, type, label, content, created_at, metadata)
      SELECT value->>'id', value->>'ownerId', value->>'type', value->>'label', value->>'content',
             value->>'createdAt', value->'metadata' FROM json_each(?) WHERE changes()=1`)
      .bind(JSON.stringify(nodes));
  }

  async hasTurnNodes(ids: string[], ownerId: string, conversationId: string, messageId: string,
    memories?: { type: string; summary: string }[]): Promise<boolean> {
    if (memories && ids.length !== memories.length) return false;
    const expected = ids.map((id, i) => ({ id, type: memories?.[i]?.type, summary: memories?.[i]?.summary }));
    const row = await this.db.prepare(`SELECT count(*) AS present FROM json_each(?) expected
      JOIN bemax_memory_nodes n ON n.id=expected.value->>'id' AND n.owner_id=?
      WHERE (json_type(expected.value,'$.summary') IS NULL OR
             (n.type=expected.value->>'type' AND n.content=expected.value->>'summary'))
        AND json_valid(n.metadata) AND json_extract(n.metadata, '$.source')='conversation-consolidation'
        AND json_array_length(n.metadata, '$.sourceMessageIds')=1
        AND json_extract(n.metadata, '$.conversationId')=?
        AND json_extract(n.metadata, '$.sourceMessageIds[0]')=?`)
      .bind(JSON.stringify(expected), ownerId, conversationId, messageId).first<{ present: number }>();
    return row?.present === ids.length;
  }

  async getNode(id: string, ownerId: string): Promise<MemoryNode | null> {
    const row = await this.db.prepare("SELECT id, owner_id, type, label, content, created_at, metadata FROM bemax_memory_nodes WHERE id = ? AND owner_id = ?")
      .bind(id, ownerId).first<NodeRow>();
    return row ? this.toNode(row) : null;
  }

  async link(ownerId: string, sourceId: string, targetId: string, relation: string): Promise<MemoryEdge> {
    if (sourceId === targetId) throw new Error("A memory node cannot link to itself");
    const [source, target] = await Promise.all([this.getNode(sourceId, ownerId), this.getNode(targetId, ownerId)]);
    if (!source || !target) throw new Error("Both memory nodes must exist for this owner");
    const edge: MemoryEdge = { id: crypto.randomUUID(), ownerId, sourceId, targetId, relation: relation.trim().slice(0, 100), createdAt: new Date().toISOString() };
    if (!edge.relation) throw new Error("Relationship label is required");
    await this.db.prepare("INSERT INTO bemax_memory_edges (id, owner_id, source_id, target_id, relation, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(edge.id, edge.ownerId, edge.sourceId, edge.targetId, edge.relation, edge.createdAt).run();
    return edge;
  }

  async neighbors(id: string, ownerId: string, limit = 50): Promise<Array<{ node: MemoryNode; edge: MemoryEdge }>> {
    const boundedLimit = Math.max(1, Math.min(Math.floor(limit), 100));
    const result = await this.db.prepare(
      "SELECT n.id, n.owner_id, n.type, n.label, n.content, n.created_at, n.metadata, e.id AS edge_id, e.source_id, e.target_id, e.relation, e.created_at AS edge_created_at FROM bemax_memory_edges e INNER JOIN bemax_memory_nodes n ON n.id = CASE WHEN e.source_id = ? THEN e.target_id ELSE e.source_id END AND n.owner_id = e.owner_id WHERE e.owner_id = ? AND (e.source_id = ? OR e.target_id = ?) ORDER BY e.created_at DESC LIMIT ?",
    ).bind(id, ownerId, id, id, boundedLimit).all<NodeRow & { edge_id: string; source_id: string; target_id: string; relation: string; edge_created_at: string }>();
    return (result.results ?? []).map((row) => ({ node: this.toNode(row), edge: {
      id: row.edge_id, ownerId, sourceId: row.source_id, targetId: row.target_id, relation: row.relation, createdAt: row.edge_created_at,
    } }));
  }

  private toNode(row: NodeRow): MemoryNode {
    return { id: row.id, ownerId: row.owner_id, type: row.type, label: row.label, content: row.content,
      createdAt: row.created_at, metadata: row.metadata ? JSON.parse(row.metadata) as Record<string, unknown> : undefined };
  }
}
