import type { AnalysisEvent } from "./events";

export function replayFacts(events: readonly Pick<AnalysisEvent, "ply" | "color" | "capturedPiece" | "promotion" | "check">[], ply: number) {
  const counts = {
    w: { moves: 0, captures: 0, checks: 0, promotions: 0 },
    b: { moves: 0, captures: 0, checks: 0, promotions: 0 },
  };
  for (const event of events) {
    if (event.ply > ply) continue;
    const side = counts[event.color];
    side.moves++;
    if (event.capturedPiece) side.captures++;
    if (event.check) side.checks++;
    if (event.promotion) side.promotions++;
  }
  return counts;
}
