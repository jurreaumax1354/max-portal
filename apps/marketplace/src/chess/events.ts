import {
  Chess,
  type Color,
  type Move,
  type PieceSymbol,
  type Square,
} from "chess.js";
import { advanceOrigins, originsOf, roleChanges, roleMap } from "./careers";

export type Observation = {
  kind: "fact" | "calculation" | "candidate" | "experimental" | "narrative";
  text: string;
  counterevidence?: string;
};

export type AnalysisEvent = {
  schema: "max-chess/analysis/1";
  gameId: string;
  ply: number;
  before: string;
  after: string;
  san: string;
  from: Square;
  to: Square;
  color: Color;
  piece: PieceSymbol;
  lineage: string;
  captured?: string;
  capturedPiece?: PieceSymbol;
  materialDelta: number;
  rook?: string;
  promotion?: PieceSymbol;
  changes: ReturnType<typeof roleChanges>;
  attacks: Square[];
  defenders: Square[];
  challengers: Square[];
  check: boolean;
  material: number;
  previousPly?: number;
  observations: Observation[];
};

const points = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Only consume a contiguous chess.js move history; no PGN tags, actor or draft data. */
export function buildEvents(
  moves: readonly Move[],
  source: string,
): AnalysisEvent[] {
  if (!moves.length) return [];
  const board = new Chess(moves[0].before);
  const origins = originsOf(board);
  const lastMove = new Map<string, number>();
  let prior = roleMap(board, origins);
  let material = board
    .board()
    .flat()
    .reduce(
      (sum, p) => sum + (p ? points[p.type] * (p.color === "w" ? 1 : -1) : 0),
      0,
    );

  return moves.map((input, index) => {
    const ply = index + 1;
    const move = board.move({
      from: input.from,
      to: input.to,
      promotion: input.promotion,
    });
    const { before, after, san, from, to, color, piece, promotion } = move;
    if (input.before !== before || input.after !== after || input.san !== san ||
        input.color !== color || input.piece !== piece || input.captured !== move.captured || input.promotion !== promotion) {
      throw new Error(`Move history mismatch at ply ${ply}`);
    }
    const { lineage, captured, rook } = advanceOrigins(origins, move);
    const next = roleMap(board, origins);
    const changes = roleChanges(prior, next);
    prior = next;
    const attacks = next
      .get(lineage)!
      .targets.filter((square) => board.get(square)?.color !== color);
    const defenders = board.attackers(to, color);
    const challengers = board.attackers(to, board.turn());
    const check = board.isCheck();
    const previousPly = lastMove.get(lineage);
    lastMove.set(lineage, ply);
    if (rook) lastMove.set(rook, ply);
    const gain =
      (move.captured ? points[move.captured] : 0) +
      (promotion ? points[promotion] - 1 : 0);
    material += color === "w" ? gain : -gain;
    const observations: Observation[] = [
      {
        kind: "fact",
        text: `${color === "w" ? "White" : "Black"} played ${san} · ${from} → ${to}${captured ? `, capturing ${captured}` : ""}.`,
      },
      {
        kind: "calculation",
        text: `Material (White minus Black): ${material}. Count pawns 1, knights and bishops 3, rooks 5, queens 9.`,
      },
    ];
    if (attacks.length >= 2)
      observations.push({
        kind: "candidate",
        text: `Possible fork: the mover attacks ${attacks.join(", ")}.`,
        counterevidence: challengers.length
          ? `The mover is attacked from ${challengers.join(", ")}.`
          : "A pin or defensive reply may prevent either capture.",
      });
    if (challengers.length && !defenders.length)
      observations.push({
        kind: "candidate",
        text: `Loose piece on ${to}: attacked from ${challengers.join(", ")} with no geometric defender.`,
        counterevidence: check
          ? "The opponent must first answer check."
          : "An attacker may be pinned or a capture may allow a stronger reply.",
      });
    if (previousPly !== undefined)
      observations.push({
        kind: "experimental",
        text: `Repeat deployment: ${lineage} last moved at ply ${previousPly}, ${ply - previousPly} plies ago.`,
        counterevidence:
          "Repeated moves can be forced. Frequency alone cannot establish wasted time.",
      });
    return {
      schema: "max-chess/analysis/1",
      gameId: source,
      ply,
      before,
      after,
      san,
      from,
      to,
      color,
      piece,
      lineage,
      captured,
      capturedPiece: move.captured,
      materialDelta: gain === 0 ? 0 : color === "w" ? gain : -gain,
      rook,
      promotion,
      changes,
      attacks,
      defenders,
      challengers,
      check,
      material,
      previousPly,
      observations,
    };
  });
}
