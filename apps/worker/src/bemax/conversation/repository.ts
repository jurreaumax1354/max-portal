import { liveWriter, SessionEnded } from "../../session-write.js";
import type { AppendMessageInput, Conversation, ConversationMessage, CreateConversationInput } from "./types.js";

interface ConversationRow {
  id: string;
  owner_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  role: ConversationMessage["role"];
  content: string;
  created_at: string;
  metadata: string | null;
}

/** D1-backed, owner-scoped conversation persistence. */
export class ConversationRepository {
  constructor(private readonly db: D1Database) {}

  async create(input: CreateConversationInput): Promise<Conversation> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const title = input.title?.trim().slice(0, 160) || "New conversation";
    await this.db.prepare(
      "INSERT INTO bemax_conversations (id, owner_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    ).bind(id, input.ownerId, title, now, now).run();
    return { id, ownerId: input.ownerId, title, createdAt: now, updatedAt: now };
  }

  async get(id: string, ownerId: string): Promise<Conversation | null> {
    const row = await this.db.prepare(
      "SELECT id, owner_id, title, created_at, updated_at FROM bemax_conversations WHERE id = ? AND owner_id = ?",
    ).bind(id, ownerId).first<ConversationRow>();
    return row ? this.toConversation(row) : null;
  }

  async list(ownerId: string, limit = 50): Promise<Conversation[]> {
    const boundedLimit = Math.max(1, Math.min(Math.floor(limit), 100));
    const result = await this.db.prepare(
      "SELECT id, owner_id, title, created_at, updated_at FROM bemax_conversations WHERE owner_id = ? ORDER BY updated_at DESC LIMIT ?",
    ).bind(ownerId, boundedLimit).all<ConversationRow>();
    return (result.results ?? []).map((row) => this.toConversation(row));
  }

  async append(input: AppendMessageInput, sessionId: string | null = null, id: string = crypto.randomUUID()): Promise<ConversationMessage> {
    const owner = await this.get(input.conversationId, input.ownerId);
    if (!owner) throw new Error("Conversation not found");
    const content = input.content.trim();
    if (!content || content.length > 100_000) throw new Error("Message content must be between 1 and 100000 characters");
    const createdAt = new Date().toISOString();
    const metadata = input.metadata === undefined ? null : JSON.stringify(input.metadata);
    const [write] = await this.db.batch([
      this.db.prepare(`INSERT INTO bemax_messages (id, conversation_id, role, content, created_at, metadata) SELECT ?, ?, ?, ?, ?, ? WHERE ${liveWriter}`)
        .bind(id, input.conversationId, input.role, content, createdAt, metadata, sessionId, sessionId, input.ownerId),
      this.db.prepare("UPDATE bemax_conversations SET updated_at = MAX(updated_at, ?) WHERE id = ? AND owner_id = ? AND EXISTS (SELECT 1 FROM bemax_messages WHERE id=?)")
        .bind(createdAt, input.conversationId, input.ownerId, id),
    ]);
    if (!write?.meta.changes) throw new SessionEnded();
    return { id, conversationId: input.conversationId, role: input.role, content, createdAt, metadata: input.metadata };
  }

  async messages(conversationId: string, ownerId: string, limit = 100): Promise<ConversationMessage[]> {
    if (!await this.get(conversationId, ownerId)) throw new Error("Conversation not found");
    const boundedLimit = Math.max(1, Math.min(Math.floor(limit), 500));
    const result = await this.db.prepare(
      "SELECT m.id, m.conversation_id, m.role, m.content, m.created_at, m.metadata FROM bemax_messages m INNER JOIN bemax_conversations c ON c.id = m.conversation_id WHERE m.conversation_id = ? AND c.owner_id = ? ORDER BY m.created_at DESC, m.rowid DESC LIMIT ?",
    ).bind(conversationId, ownerId, boundedLimit).all<MessageRow>();
    return (result.results ?? []).reverse().map((row) => ({
      id: row.id,
      conversationId: row.conversation_id,
      role: row.role,
      content: row.content,
      createdAt: row.created_at,
      metadata: row.metadata ? JSON.parse(row.metadata) as Record<string, unknown> : undefined,
    }));
  }

  private toConversation(row: ConversationRow): Conversation {
    return { id: row.id, ownerId: row.owner_id, title: row.title, createdAt: row.created_at, updatedAt: row.updated_at };
  }
}
