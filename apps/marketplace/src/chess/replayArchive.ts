import { Chess } from "chess.js";
import type { AnalysisEvent } from "./events";
import { recordMove } from "./match";

/** Rebuild an anonymous recorded sequence. A resignation or agreed draw
 * cannot be inferred from moves, so only board-derived results are exported. */
export function replayPgn(events: readonly Pick<AnalysisEvent, "before" | "after" | "san">[]) {
  if (!events.length) return null;
  const board = new Chess(events[0].before);
  for (const event of events) {
    if (board.fen() !== event.before) throw Error("Replay is discontinuous.");
    const move = board.move(event.san, { strict: true });
    if (move.after !== event.after) throw Error("Replay position does not match its move.");
  }
  board.setHeader("Event", "MAX-CHESS · anonymous replay");
  recordMove(board);
  return board.pgn();
}

export function downloadRecord(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
