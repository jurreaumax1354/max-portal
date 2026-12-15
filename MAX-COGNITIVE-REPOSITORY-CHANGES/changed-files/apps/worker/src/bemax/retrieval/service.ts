import { selectFindings } from "../evidence/qualification.js";
import type { MemoryNode } from "../memory-graph/types.js";
import type { MemoryRepository } from "./repository.js";
import type { VectorSearch } from "./vector-search.js";

export class MemoryRetrievalService {
  constructor(
    private readonly repository: MemoryRepository,
    private readonly vectorSearch?: VectorSearch,
  ) {}

  async retrieveForChat(query: string, ownerId: string, limit?: number): Promise<MemoryNode[]> {
    if (!ownerId.trim()) throw new Error("Owner identity is required");
    if (this.repository.evidence) {
      // Incomplete evidence must not take ordinary chat offline or leak partial context.
      const records = await this.repository.evidence(ownerId, null, Date.now()).catch(() => null);
      if (!records) return [];
      const { selected } = selectFindings(query, records, Math.max(1, Math.min(limit ?? 50, 100)));
      return selected.flatMap((r) =>
        r.node && !(r.node.type === "evidence" && r.evidence.status !== "verified") &&
          r.evidence.status !== "conflicting" && r.evidence.status !== "candidate" ? [r.node] : [],
      );
    }
    return this.retrieve(query, ownerId, limit);
  }

  async retrieve(query: string, ownerId: string, limit?: number): Promise<MemoryNode[]> {
    if (!ownerId.trim()) throw new Error("Owner identity is required");
    if (this.vectorSearch) {
      const vectorResults = await this.vectorSearch.search(query, ownerId, limit);
      if (vectorResults.length) return vectorResults;
    }
    return this.repository.search(query, ownerId, limit);
  }

  getById(id: string, ownerId: string): Promise<MemoryNode | null> {
    return this.repository.getById(id, ownerId);
  }

  async save(memory: MemoryNode): Promise<void> {
    await this.repository.save(memory);
    if (this.vectorSearch) await this.vectorSearch.index(memory);
  }
}
