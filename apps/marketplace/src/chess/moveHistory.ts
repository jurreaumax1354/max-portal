import type { Chess, Move } from "chess.js";

export type RedoGroup = ReadonlyArray<Pick<Move, "san" | "before" | "after">>;

export function undoGroup(game: Chess, computer: boolean): RedoGroup {
  const last = game.undo();
  if (!last) return [];
  // In practice, undo a completed exchange back to the player's turn.
  const preceding = computer && game.turn() === "b" ? game.undo() : null;
  return preceding ? [preceding, last] : [last];
}

export function redoGroup(game: Chess, group: RedoGroup): boolean {
  if (!group.length) return false;
  let applied = 0;
  try {
    for (const { before, after, san } of group) {
      if (game.fen() !== before) throw new Error("Redo position changed");
      const move = game.move(san, { strict: true });
      applied++;
      if (move.after !== after) throw new Error("Redo result changed");
    }
    return true;
  } catch {
    while (applied-- > 0) game.undo();
    return false;
  }
}
