import { Chess, type Move } from "chess.js";

/** Build a private rules instance before changing the visible game. */
export function readStudy(text: string, format: "PGN" | "FEN") {
  if (!text.trim() || text.length > 100_000)
    throw Error("Enter one record up to 100,000 characters.");
  if (format === "FEN") return new Chess(text.trim());
  const game = new Chess();
  game.loadPgn(text.trim());
  if (!game.history().length) throw Error("Include at least one move.");
  return game;
}

/** Retain the entire prefix so threefold repetition and custom starting positions survive. */
export function replayAt(moves: readonly Move[], ply: number) {
  if (!moves.length || !Number.isInteger(ply) || ply < 0 || ply > moves.length)
    throw Error("Unknown replay frame");
  const game = new Chess(moves[0].before);
  for (const move of moves.slice(0, ply)) game.move(move.san, { strict: true });
  return game;
}
