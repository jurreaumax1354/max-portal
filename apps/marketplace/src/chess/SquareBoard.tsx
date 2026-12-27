import { useId, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { Chess, Move, Square } from "chess.js";

import BoardPiece from "./BoardPiece";
import { boardFinishes, environments, type BoardAppearance } from "./visuals/presets";

const names = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
export type BoardProps = {
  game: Chess;
  selected: Square | null;
  moves: Square[];
  flipped: boolean;
  last?: Move;
  onSquare: (square: Square) => void;
  onCancel?: () => void;
  readOnly: boolean;
};

/** DOM order is visual order, including after a flip. Avoid wrapping across ranks. */
export function navigateSquares(event: KeyboardEvent<HTMLDivElement>) {
  if (
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    !(event.target instanceof HTMLButtonElement)
  )
    return;
  const squares = event.currentTarget.querySelectorAll("button");
  const index = Array.from(squares).indexOf(event.target);
  const column = index % 8;
  const next: Record<string, number> = {
    ArrowUp: index - 8,
    ArrowDown: index + 8,
    ArrowLeft: column ? index - 1 : index,
    ArrowRight: column === 7 ? index : index + 1,
    Home: index - column,
    End: index - column + 7,
  };
  if (!Object.hasOwn(next, event.key)) return;
  event.preventDefault();
  squares[next[event.key]]?.focus();
}

export default function SquareBoard({
  game,
  selected,
  moves,
  flipped,
  last,
  onSquare,
  onCancel,
  readOnly,
  fallback = false,
  appearance,
  showCoordinates = true,
}: BoardProps & { fallback?: boolean; appearance?: BoardAppearance; showCoordinates?: boolean }) {
  const [focus, setFocus] = useState<Square>(
    selected ?? (game.turn() === "w" ? "e2" : "e7"),
  );
  const hint = useId();
  const squares = game.board().flat();
  if (flipped) squares.reverse();
  const finish = appearance && boardFinishes[appearance.finish === "environment" ? environments[appearance.environment].board : appearance.finish];
  const hex = (color: number) => `#${color.toString(16).padStart(6, "0")}`;
  const colors = finish ? { "--chess-light": hex(finish.light[0]), "--chess-dark": hex(finish.dark[0]) } as CSSProperties : undefined;
  const check = game.isCheck();
  return (
    <>
      <span className="arena-announcement" id={hint}>
        Arrow keys explore the board. Home and End move to the edge of a rank.{" "}
        {readOnly
          ? "This position is read only."
          : "Enter or Space selects a piece or plays a move."}
      </span>
      <div
        role="group"
        className={fallback ? "chess-perspective-board" : "chess-2d"}
        style={colors}
        aria-label={fallback ? "Fallback chess board" : "Chess board"}
        aria-describedby={hint}
        onKeyDown={event => {
          if (event.key === "Escape" && onCancel && selected && !readOnly) {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          } else navigateSquares(event);
        }}
      >
        {squares.map((piece, i) => {
          const index = flipped ? 63 - i : i;
          const square =
            `${"abcdefgh"[index % 8]}${8 - Math.floor(index / 8)}` as Square;
          const legal = moves.includes(square);
          const capture =
            legal &&
            (piece ||
              (selected &&
                game.get(selected)?.type === "p" &&
                selected[0] !== square[0]));
          const trail = square === last?.from || square === last?.to;
          const checkedKing = check && piece?.type === "k" && piece.color === game.turn();
          return (
            <button
              key={square}
              type="button"
              tabIndex={focus === square ? 0 : -1}
              onFocus={() => setFocus(square)}
              aria-label={`${square} ${piece ? `${piece.color === "w" ? "white" : "black"} ${piece.type}` : "empty"}`}
              aria-description={
                [
                  piece && names[piece.type],
                  legal && (capture ? "Legal capture" : "Legal destination"),
                  trail && "Last move",
                  checkedKing && "King in check",
                  readOnly && "Read only",
                ]
                  .filter(Boolean)
                  .join(". ") || undefined
              }
              aria-disabled={readOnly || undefined}
              aria-pressed={selected === square}
              className={[
                game.squareColor(square),
                (selected === square || legal) && "selected",
                legal && "destination",
                capture && "capture",
                trail && "trail",
                checkedKing && "king-in-check",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => {
                if (!readOnly) onSquare(square);
              }}
            >
              {piece && <BoardPiece color={piece.color} type={piece.type} />}
              {showCoordinates && i % 8 === 0 && <small aria-hidden="true" className="rank">{square[1]}</small>}
              {showCoordinates && i >= 56 && <small aria-hidden="true" className="file">{square[0]}</small>}
            </button>
          );
        })}
      </div>
      <span
        className="arena-announcement"
        aria-live="polite"
        aria-atomic="true"
      >
        {selected &&
          `Selected ${selected}. Legal moves: ${moves.join(", ") || "none"}.`}
      </span>
    </>
  );
}
