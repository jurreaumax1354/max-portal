import { Chess, SQUARES, type Square } from "chess.js";

export const HUD_ORIGIN = import.meta.env.DEV ? "http://localhost:5173" : "https://portal-os1.pages.dev";
export const ARENA_ORIGIN = import.meta.env.DEV ? "http://localhost:5174" : "https://marketplace.maxjurrreau1350.workers.dev";
export const READY = "max-chess/1/ready";

export function destinations(game: Chess, selected: Square | null) {
  return selected ? [...new Set(game.moves({ square: selected, verbose: true }).map(m => m.to))] : [];
}

export function position(game: Chess, selected: Square | null, replay: boolean) {
  const last = game.history({ verbose: true }).at(-1);
  return {
    type: "max-chess/1/position" as const, fen: game.fen(), selected, replay,
    last: last ? { before: last.before, san: last.san } : null,
  };
}

type Frame = ReturnType<typeof position> & { sequence: number };

// Reconstruct a private rules instance. Never accept legal targets or pressure from the wire.
export function decodePosition(input: unknown, previous: number) {
  if (!input || typeof input !== "object") return null;
  const { type, sequence, fen, selected, replay, last } = input as Frame;
  if (type !== "max-chess/1/position" || !Number.isSafeInteger(sequence) || sequence <= previous ||
      typeof fen !== "string" || fen.length > 128 || typeof replay !== "boolean" ||
      (selected !== null && !SQUARES.includes(selected))) return null;
  try {
    if (last !== null && (!last || typeof last.before !== "string" || last.before.length > 128 ||
        typeof last.san !== "string" || last.san.length > 12)) return null;
    const game = new Chess(last ? last.before : fen);
    const move = last ? game.move(last.san, { strict: true }) : null;
    if (game.fen() !== fen || (selected && game.get(selected)?.color !== game.turn())) return null;
    return { sequence, game, selected, replay, move };
  } catch { return null; }
}
