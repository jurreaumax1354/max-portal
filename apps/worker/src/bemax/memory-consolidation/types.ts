import type { MemoryNodeType } from "../memory-graph/types.js";

export interface MemoryNode {
  id: string;
  ownerId: string;
  type: Extract<MemoryNodeType, "risk" | "evidence" | "brief" | "opportunity">;
  title: string;
  summary: string;
  confidence: number;
  sourceMessageIds?: string[];
}

export type MemoryRelationship = "supports" | "contradicts" | "relates";

export interface MemoryLink {
  sourceId: string;
  targetId: string;
  relationship: MemoryRelationship;
}

export interface ConsolidationResult {
  memories: MemoryNode[];
  links: MemoryLink[];
  candidateToRetained: Record<string, string>;
}

/** Owner-scoped persistence contract for consolidated conversation memories. */
export interface MemoryRepository {
  saveMemory(memory: MemoryNode): Promise<void>;
  saveLink(ownerId: string, sourceId: string, targetId: string, relationship: MemoryRelationship): Promise<void>;
  related(id: string, ownerId: string): Promise<MemoryNode[]>;
}
