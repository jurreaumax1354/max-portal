import { Chess } from "chess.js";
import { expect, it } from "vitest";
import { guidance, interpret } from "../chessAssistant";
import { researchBoard, researchRecord } from "../research";
import { readStudy } from "../study";
import type { StockfishEvidence } from "../stockfishAnalysis";

const game = readStudy("1. e4 e5 2. Nf3 *", "PGN");
const moves = game.history({ verbose: true });
const fen = moves[0].after;
const context = { source: "Study", moves, ply: 1, status: "Black to move", pgn: game.pgn() };
const fixture: StockfishEvidence = {
  engine: "Stockfish test fixture", packageVersion: "10.0.2", provider: "stockfish.js", author: null,
  configurationSource: "uci-reported-defaults-and-multipv", scorePerspective: "side-to-move",
  settings: { depth: 6, threads: 1, hashMb: 16, variant: "chess", chess960: false, multiPV: 3 },
  startedAt: "2026-12-27T00:00:00Z", completedAt: "2026-12-27T00:00:01Z", fen,
  bestMove: "c7c5", lines: [
    { rank: 1, depth: 6, score: { type: "cp", value: -25, bound: "upper" }, moves: ["c7c5", "g1f3"] },
  ],
};

it("reconstructs a PGN prefix and makes repeatable observations without changing the match", () => {
  const before = game.fen();
  const record = researchRecord(fen, context, fixture);
  expect(record).toEqual(researchRecord(fen, context, fixture));
  expect(record.candidates[0].san).toEqual(["c5", "Nf3"]);
  expect(record.evidence.lines[0].score.bound).toBe("upper");
  expect(record.distortion).toBeNull();
  expect(record.historicalNovelty).toBeNull();
  expect(interpret(record, "Beginner")).toContain("pawn from c7 to c5");
  expect(interpret(record, "Expert")).toContain("Nf3");
  expect(game.fen()).toBe(before);
});

it("refuses illegal lines, stale analysis, mismatched and malformed PGNs", () => {
  expect(() => researchRecord(fen, { ...context, ply: 2 }, fixture)).toThrow();
  expect(() => researchRecord(fen, { ...context, pgn: "1. e5" }, fixture)).toThrow();
  expect(() => researchRecord(fen, context, { ...fixture, fen: game.fen() })).toThrow();
  expect(() => researchRecord(fen, context, { ...fixture, lines: [{ ...fixture.lines[0], moves: ["c7c5", "e4e7"] }] })).toThrow();
  expect(() => researchBoard("8/8/8/8/8/8/k7/K7 w - - 0 1")).toThrow();
});

it("answers from the displayed ply and only requests search for analysis intents", () => {
  const ask = (q: string) => guidance(q, "Intermediate", fen, context);
  expect(ask("Review my game")).toContain("e4");
  expect(ask("Review my game")).not.toContain("Nf3");
  expect(ask("Explain c5")).toContain("Black");
  expect(ask("What is my FEN?")).toBe(fen);
  expect(ask("Show tactics")).toContain("MAX heuristic");
  expect(ask("How to play this opening?")).toContain("Illustrative");
  expect(ask("Compare candidates")).toBeNull();
  expect(ask("Open staff analysis")).toContain("Only local");
  expect(ask("Order coffee")).toContain("Ask about");
  expect(guidance("best move", "Expert", "invalid", context)).toContain("Invalid");
  expect(new Chess(fen).turn()).toBe("b");
});
