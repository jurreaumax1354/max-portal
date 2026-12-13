import { Chess, type Move, type Square } from "chess.js";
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
  const last = history[end - 1];
  if (!last) return [];
  let square = last.to;
  const path: string[] = [];
  for (let i = end - 1; i >= 0; i--) {
    const move = history[i];
    if (move.color !== last.color) continue;
    if (move.to === square) {
      path.unshift(move.san);
      square = move.from;
    } else if (move.isKingsideCastle() || move.isQueensideCastle()) {
      const kingSide = move.isKingsideCastle();
      if (square === `${kingSide ? "f" : "d"}${move.from[1]}`) {
        path.unshift(`${move.san} (rook)`);
        square = `${kingSide ? "h" : "a"}${move.from[1]}` as Square;
      }
    }
  }
  return [square, ...path];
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
