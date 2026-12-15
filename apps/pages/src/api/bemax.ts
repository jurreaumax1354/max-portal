import { api, apiWithRetry } from "./client";

export interface BemaxConversation { id: string; title: string; createdAt: string; updatedAt: string; }
export interface BemaxConversationMessage { id: string; conversationId: string; role: "system" | "user" | "assistant"; content: string; createdAt: string; metadata?: { confidence?: number; webSources?: WebSource[] }; }
export interface WebSource { id: string; title: string; url: string; snippet: string; pageStatus?: "read" | "unavailable" | "not_attempted"; pageText?: string; truncated?: boolean;
  contentSha256?: string; fetchedAt?: string; contentWarning?: "instruction-like content omitted"; }
export interface BemaxChatResponse { response: string; memoriesUsed: string[]; confidence: number; memoriesCreated?: string[]; memoryIdMap?: Record<string, string>; webSources?: WebSource[]; }
export interface BemaxMemory { id: string; label: string; content: string; confidence: number; type: string; }
export interface BemaxToolResult { success: boolean; output: unknown; }

export function createConversation(title = "BEEMAX HUD Session") {
  // Creation is not retried automatically: a timed-out POST may already have created a conversation.
  return api<BemaxConversation>("/api/bemax/conversations", { method: "POST", body: JSON.stringify({ title }) });
}
export function listConversations() {
  return apiWithRetry<BemaxConversation[]>("/api/bemax/conversations");
}
export function getConversationMessages(conversationId: string) {
  return apiWithRetry<BemaxConversationMessage[]>(`/api/bemax/conversations/${encodeURIComponent(conversationId)}/messages`);
}
export function chatBemax(conversationId: string, message: string, webSearch = false, turnKey: string = crypto.randomUUID()) {
  return api<BemaxChatResponse>("/api/bemax/chat", { method: "POST", headers: { "Idempotency-Key": turnKey }, body: JSON.stringify({ conversationId, message, ...(webSearch ? { webSearch: true } : {}) }) });
}
interface EvidenceTrace {
  id: string; status: string; reason: string; messageId?: string; reviewId?: string;
  icvId?: string; assignmentId?: string; workflowId?: string; stepId?: string;
  observedAt?: string; expiresAt?: string; reportedConfidence?: "low";
}
export function askEvidence(conversationId: string, message: string, scope: { projectId?: string; gameId?: string }) {
  return api<{ response: string; evidence: EvidenceTrace[]; excluded: EvidenceTrace[] }>("/api/bemax/chat", {
    method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ conversationId, message, evidence: true, ...scope }),
  });
}
export function searchMemory(query: string) {
  return apiWithRetry<BemaxMemory[]>(`/api/bemax/memory?q=${encodeURIComponent(query)}`);
}
export function executeTool(toolId: "max-sim.latest", input: { gameId: string }) {
  return api<BemaxToolResult>("/api/bemax/tools/execute", { method: "POST", body: JSON.stringify({ toolId, input }) });
}
