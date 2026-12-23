import type { EmergentPattern } from "./discovery.js";
export class NoveltyScorer {
  score(pattern: Pick<EmergentPattern, "sourceDomains" | "insight">, existingInsights: string[]): number {
    const text = pattern.insight.toLocaleLowerCase().trim();
    if (!text) return 0;
    const words = new Set(text.match(/[\p{L}\p{N}]{3,}/gu) ?? []);
    if (!words.size) return 0;
    let bestOverlap = 0;
    for (const existing of existingInsights) {
      const prior = new Set(existing.toLocaleLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
      let overlap = 0;
      for (const word of words) if (prior.has(word)) overlap++;
      bestOverlap = Math.max(bestOverlap, overlap);
      if (bestOverlap === words.size) break;
    }
    const textualNovelty = 1 - bestOverlap / words.size;
    const domainNovelty = Math.min(1, Math.max(0, (new Set(pattern.sourceDomains).size - 1) * 0.2));
    return Number(Math.max(0, Math.min(1, textualNovelty * 0.8 + domainNovelty * 0.2)).toFixed(3));
  }
}
