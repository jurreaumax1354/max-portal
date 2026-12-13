import type { Message } from "../conversation/compat.js";
import { MemoryExtractor } from "./extractor.js";
import { MemoryLinker } from "./linker.js";
import { MemoryScorer } from "./scoring.js";
import type { ConsolidationResult } from "./types.js";

export class MemoryConsolidator {
  constructor(
    private readonly ownerId: string,
    private readonly extractor = new MemoryExtractor(),
    private readonly scorer = new MemoryScorer(),
    private readonly linker = new MemoryLinker(),
  ) {
    if (!ownerId.trim()) throw new Error("Owner identity is required");
  }

  consolidate(messages: Message[]): ConsolidationResult {
    if (messages.length > 500) throw new Error("Consolidation accepts at most 500 messages");
    const retained = new Map<string, ConsolidationResult["memories"][number]>();
    const candidateToRetained: Record<string, string> = {};
    for (const candidate of this.extractor.extract(messages, this.ownerId)) {
      const memory = this.scorer.score(candidate);
      const key = `${memory.type}:${memory.summary.toLocaleLowerCase()}`;
      const existing = retained.get(key);
      if (existing) {
        existing.sourceMessageIds = [...new Set([...(existing.sourceMessageIds ?? []), ...(memory.sourceMessageIds ?? [])])];
      } else {
        retained.set(key, memory);
      }
      candidateToRetained[memory.id] = existing?.id ?? memory.id;
    }
    const memories = [...retained.values()];
    return { memories, links: this.linker.link(memories), candidateToRetained };
  }
}
