import { Chess } from "chess.js";
import { expect, it } from "vitest";
import { flagshipMoves, gameStatus } from "../battle";
import { localRoles } from "../careers";
import { analyze, historyFor, lenses } from "../development";
import { evaluateDoctrineTelemetry } from "../maxChessDoctrine";
import { careerOf, lensStory, matchEvidence } from "../temporal";

it("records stationary role changes and closes a lineage on capture", () => {
  const game = matchEvidence(flagshipMoves(), "demo");
  expect(game.initial.size).toBe(32);
  const pawn = careerOf(game, "wp@e2");
  expect(pawn.events.find((e) => e.frame.ply === 2)).toMatchObject({
    fact: "Stationary",
    gained: ["Attacker"],
    next: { square: "e4" },
  });
  expect(pawn.longest!.end).toBeLessThan(6);
  expect(pawn.events.at(-1)).toMatchObject({ fact: "Captured", frame: { ply: 6 }, next: undefined });
  expect(
    careerOf(game, "bn@g8")
      .events.filter((e) => e.fact === "Moved")
      .map((e) => e.frame.move.san),
  ).toEqual(["Nf6", "Nxd5", "Nxc3"]);
  expect(careerOf(game, "bn@b8").events.some((e) => e.fact === "Moved")).toBe(false);
});

it("reconciles HUD-local and full-game roles, including promotion and castling", () => {
  for (const pgn of [
    '[SetUp "1"]\n[FEN "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"]\n\n1. O-O O-O-O 2. Rf2',
    '[SetUp "1"]\n[FEN "7k/P7/8/8/8/8/8/7K w - - 0 37"]\n\n37. a8=Q+ Kh7 38. Qe4+',
    "1. e4 a6 2. e5 d5 3. exd6",
  ]) {
    const board = new Chess();
    board.loadPgn(pgn);
    const game = matchEvidence(board.history({ verbose: true }), "local");
    for (const e of game.events) {
      const hud = localRoles(e.move);
      expect(e.changes.find((c) => c.origin === e.lineage)).toMatchObject({ prior: hud.before, next: hud.after });
      expect(hud.after.roles).toEqual(e.roles);
    }
    if (game.events[0].rook)
      expect(careerOf(game, "wr@h1").events[0]).toMatchObject({ fact: "Castled rook", next: { square: "f1" } });
    if (game.events[0].move.promotion) expect(careerOf(game, "wp@a7").events[0].fact).toBe("Promoted to Q");
  }
});

it("uses the same twelve lens rules for black and white across review and replay", () => {
  const board = new Chess();
  board.loadPgn("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 5. Nxe5 Nf6 6. Nf3 Nxe4");
  const moves = board.history({ verbose: true });
  const single = matchEvidence(moves, "Arena");
  expect(lenses).toHaveLength(12);
  for (const side of ["w", "b"] as const) {
    const review = analyze({
      id: "test",
      number: 1,
      startFen: moves[0].before,
      side,
      moves: moves.map((m) => ({ san: m.san, color: m.color, number: Number(m.before.split(" ")[5]) })),
    });
    lenses.forEach((rule, index) => {
      const story = lensStory(single.events, side, index);
      expect(story.support.map((e) => e.ply)).toEqual(
        historyFor([review], rule).rows[0].support.map((e) => e.ply),
      );
      expect(story.support.length + story.counter.length).toBe(6);
    });
  }
  expect(lensStory(single.events, "w", 1)).toMatchObject({ early: 0, late: 2, trend: "More frequent later" });
  expect(lensStory(single.events.slice(0, 7), "w", 1).trend).toBe("Insufficient turns");
});

it("reconciles successive pressure deltas with start and end positions", () => {
  const game = matchEvidence(flagshipMoves(), "demo");
  expect(game.reversals.length).toBeGreaterThan(0);
  expect(game.volatility).toBeGreaterThan(0);
  expect(Math.abs(game.pivot.whiteDelta)).toEqual(Math.max(...game.events.map((e) => Math.abs(e.whiteDelta))));
  expect(game.events.reduce((sum, e) => sum + e.whiteDelta, 0)).toBeCloseTo(
    evaluateDoctrineTelemetry(game.moves.at(-1)!.after).pressureScore -
      evaluateDoctrineTelemetry(game.moves[0].before).pressureScore,
  );
});

it("preserves draw history that cannot be inferred from FEN", () => {
  const board = new Chess();
  board.loadPgn("1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8");
  expect(gameStatus(board)).toBe("Draw");
  expect(gameStatus(new Chess(board.fen()))).toBe("White to move");
});
