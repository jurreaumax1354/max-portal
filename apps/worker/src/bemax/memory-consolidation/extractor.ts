import type { Message } from "../conversation/compat.js";
import type { MemoryNode } from "./types.js";

const CUES: Array<{ type: MemoryNode["type"]; pattern: RegExp }> = [
  { type: "risk", pattern: /\b(risk|threat|blocker|may fail|could fail|concern|issue)\b/i },
  { type: "opportunity", pattern: /\b(opportunity|potential|growth|could improve|upside|prospect)\b/i },
  { type: "evidence", pattern: /\b(evidence|data|metric|measured|observed|confirmed|shows|result)\b/i },
];

export function statements(content: string) {
  return content.split(/(?<=[.!?])\s+|\n+/).map((part) => part.trim());
}

/** Extracts traceable user statements; it does not infer facts from assistant text. */
export class MemoryExtractor {
  extract(messages: Message[], ownerId: string): MemoryNode[] {
    const memories: MemoryNode[] = [];
    for (const message of messages) {
      if (message.role !== "user") continue;
      const content = message.content.trim().slice(0, 20_000);
      if (!content) continue;
      for (const statement of statements(content).filter((part) => part.length >= 20)) {
        const type = CUES.find(({ pattern }) => pattern.test(statement))?.type ?? "evidence";
        memories.push({ id: crypto.randomUUID(), ownerId, type, title: statement.slice(0, 80),
          summary: statement.slice(0, 8_000), confidence: 0.5, sourceMessageIds: [message.id] });
      }
    }
    return memories;
  }
}
