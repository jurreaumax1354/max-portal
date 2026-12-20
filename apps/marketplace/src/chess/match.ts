import type { Chess } from "chess.js";

export const opponent = "MAX Practice";
export const winAgainst = (game: Chess) => game.turn() === "w" ? "0-1" : "1-0";
export const draw = "1/2-1/2";

export function claimReason(game: Chess) {
  if (game.isThreefoldRepetition()) return "threefold repetition";
  if (game.isDrawByFiftyMoves()) return "50 moves";
}

export function ending(game: Chess) {
  if (game.isCheckmate()) return { result: winAgainst(game), reason: "Checkmate" };
  if (game.isStalemate()) return { result: draw, reason: "Stalemate" };
  if (game.isInsufficientMaterial()) return { result: draw, reason: "Insufficient material" };
  if (Number(game.fen().split(" ")[4]) >= 150) return { result: draw, reason: "75 moves" };
  if (game.isThreefoldRepetition()) {
    // chess.js emits the en passant field only for a legal capture.
    const key = (fen: string) => fen.split(" ").slice(0,4).join(" ");
    const current = key(game.fen());
    const previous = game.history({ verbose: true }).filter(m => key(m.before) === current);
    if (previous.length >= 4) return { result: draw, reason: "Fivefold repetition" };
  }
}

export function finish(game: Chess, result: string, reason: string) {
  game.setHeader("Result", result);
  game.setHeader("Termination", reason);
}

export function recordMove(game: Chess) {
  const end = ending(game);
  if (end) finish(game, end.result, end.reason);
  else {
    game.setHeader("Result", "*");
    game.removeHeader("Termination");
  }
}

export function describeResult(game: Chess) {
  const end = ending(game);
  const headers = game.getHeaders();
  const result = end?.result ?? headers.Result;
  if (!["1-0", "0-1", draw].includes(result)) return "";
  const reason = end?.reason ?? headers.Termination;
  const winner = result === draw ? "Draw" : result === "1-0" ? "White wins" : "Black wins";
  return (reason ? reason + " — " : "") + winner + " · " + result;
}
