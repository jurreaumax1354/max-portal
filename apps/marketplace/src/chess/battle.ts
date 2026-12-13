import { Chess, type Move } from "chess.js";
import { advanceOrigins, originsOf } from "./careers";
import { evaluateDoctrineTelemetry } from "./maxChessDoctrine";

export function pressureShift(before: string, after: string) {
  const prior = evaluateDoctrineTelemetry(before);
  const current = evaluateDoctrineTelemetry(after);
  const squares = current.squareMap.map((square, i) => ({
    ...square,
    delta: Number((square.netPressure - prior.squareMap[i].netPressure).toFixed(2)),
  }));
  const largest = squares.filter(square => square.delta !== 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 3);
  return { squares, largest, prior, current };
}

/** Track the identity of the piece that made the displayed move, not just its type. */
export function pieceCareer(history: readonly Move[], end: number) {
  if (!history[end - 1]) return [];
  const origins = originsOf(new Chess(history[0].before));
  const path = history.slice(0,end).map(move => ({ ...advanceOrigins(origins, move), san: move.san }));
  const id = path[end - 1].lineage;
  return [id.slice(3), ...path.flatMap(e => e.lineage === id ? [e.san] : e.rook === id ? [`${e.san} (rook)`] : [])];
}

export function gameStatus(board: Chess) {
  return board.isCheckmate()
    ? `Checkmate — ${board.turn() === "w" ? "Black" : "White"} wins`
    : board.isDraw()
      ? "Draw"
      : `${board.turn() === "w" ? "White" : "Black"} to move${board.isCheck() ? " — check" : ""}`;
}

export const flagship = {
  pgn: "1. e4 d5 2. exd5 Nf6 3. Nc3 Nxd5 4. Nf3 Nxc3 5. bxc3 *",
  white: "Drunkin Tiger",
  black: "Proud Monkey",
};
export function flagshipMoves() {
  const game = new Chess();
  game.loadPgn(flagship.pgn);
  return game.history({ verbose: true });
}
