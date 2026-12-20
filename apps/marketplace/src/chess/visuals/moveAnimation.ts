import { MathUtils, type Object3D, type Vector3 } from "three";
import type { Move, PieceSymbol, Square } from "chess.js";

export const moveDuration = 280;

export type PieceShift = {
  piece: Object3D;
  from: Vector3;
  to: Vector3;
  lift: number;
  promotion?: PieceSymbol;
};

// Only an adjacent, authoritative move animates. Seeking, undo, rematch and
// replacing a study show their actual board immediately.
export function adjacentMove(previous: string, next: string, reducedMotion: boolean, last?: Move) {
  return !reducedMotion && last?.before === previous && last.after === next ? last : undefined;
}

export function originFor(move: Move, destination: Square): Square | undefined {
  if (destination === move.to) return move.from;
  const castle = move.isKingsideCastle() ? ["f", "h"] : move.isQueensideCastle() ? ["d", "a"] : null;
  if (castle && destination === castle[0] + move.from[1]) return (castle[1] + move.from[1]) as Square;
}

export function captureSquare(move: Move): Square | undefined {
  if (move.captured) return move.isEnPassant() ? (move.to[0] + move.from[1]) as Square : move.to;
}

export function applyMoveFrame(shifts: readonly PieceShift[], captured: Object3D, progress: number) {
  const eased = progress * progress * (3 - 2 * progress);
  for (const { piece, from, to, lift } of shifts) {
    piece.position.lerpVectors(from, to, eased);
    piece.position.y += 4 * lift * progress * (1 - progress);
  }
  const scale = Math.max(.001, 1 - MathUtils.smoothstep(progress, .15, .84));
  for (const ghost of captured.children) ghost.scale.setScalar(scale);
}
