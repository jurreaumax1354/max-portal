import { Chess } from "chess.js";

export const SYNTHETIC = "SYNTHETIC";
export type Concept = "checkmate" | "stalemate";
export type Terminal = Concept | "ongoing" | "illegal";

export function terminalAfter(fen: string, san: string): Terminal {
  const board = new Chess(fen);
  try {
    board.move(san, { strict: true });
  } catch {
    return "illegal";
  }
  if (board.isCheckmate()) return "checkmate";
  if (board.isStalemate()) return "stalemate";
  return "ongoing";
}

/** Accept only flat command records with the exact expected own fields. */
export function commandFields(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const fields = Object.keys(value);
  return fields.length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
