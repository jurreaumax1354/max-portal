export interface UserRequest {
  conversationId: string;
  message: string;
}

export interface BemaxResponse {
  response: string;
  memoriesUsed: string[];
  /** Mean confidence attached to cited evidence; zero when no evidence was retrieved. */
  confidence: number;
  /** Canonical IDs of durable memory nodes, populated by turn persistence. */
  memoriesCreated?: string[];
  memoryIdMap?: Record<string, string>;
  webSources?: import("../web/search.js").WebSource[];
}
