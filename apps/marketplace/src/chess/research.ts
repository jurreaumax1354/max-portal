import { Chess, type Move } from "chess.js";
import { evaluateDoctrineTelemetry } from "./maxChessDoctrine";
import type { StockfishEvidence } from "./stockfishAnalysis";
import { readStudy, replayAt } from "./study";

export type ReviewContext = {
  source: string;
  status: string;
  moves: readonly Move[];
  ply: number;
  pgn: string;
};

// FEN syntax alone doesn't exclude a position where the previous mover left its king in check.
export function researchBoard(fen: string) {
  if (fen.length > 120 || !/^[A-Za-z0-9/ -]+$/.test(fen)) throw Error("Invalid position.");
  const game = readStudy(fen, "FEN");
  const other = game.turn() === "w" ? "b" : "w";
  const king = game.findPiece({ type: "k", color: other })[0];
  if (!king || game.isAttacked(king, game.turn())) throw Error("Illegal king position.");
  return game;
}

function assessment(fen: string) {
  const { kingRingDanger, fractureSquares, knightSuffocation, pressureScore, anchorScore } = evaluateDoctrineTelemetry(fen);
  return { kingRingDanger, fractureSquares, knightSuffocation, pressureScore, anchorScore };
}

// No QGA formula or novelty baseline was recovered. Preserve provider order and score bounds.
export function researchRecord(fen: string, context: ReviewContext, evidence: StockfishEvidence) {
  const board = researchBoard(fen);
  if (evidence.fen !== fen || !evidence.lines.length || evidence.bestMove !== evidence.lines[0].moves[0])
    throw Error("Analysis does not match this position.");
  const source = context.pgn ? readStudy(context.pgn, "PGN") : board;
  const moves = source.history({ verbose: true });
  const frame = moves.length ? replayAt(moves, context.ply) : source;
  if (frame.fen() !== board.fen() || moves.length !== context.moves.length ||
      moves.some((move, i) => move.after !== context.moves[i].after) || (!moves.length && context.ply !== 0))
    throw Error("Game record does not match the displayed frame.");

  const candidates = evidence.lines.map(line => {
    const variation = new Chess(fen);
    const san = line.moves.map(uci => variation.move(uci).san);
    if (!san.length) throw Error("Empty variation.");
    const after = variation.history({ verbose: true })[0].after;
    return { rank: line.rank, san, after, ...assessment(after) };
  });
  return {
    format: "max-qga-reconstructed-workbook-v1", methodology: "maxChessDoctrine.evaluateDoctrineTelemetry",
    distortion: null, historicalNovelty: null, ranking: "Stockfish MultiPV", nodeLimit: null,
    source: context.source, sourcePgn: context.pgn || null, ply: context.ply,
    fen: board.fen(), position: assessment(fen), evidence, candidates,
  };
}

export type ResearchRecord = ReturnType<typeof researchRecord>;
