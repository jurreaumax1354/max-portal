import { Chess } from "chess.js";
import { expect, it } from "vitest";
import { buildEvents } from "../events";
import { flagshipMoves } from "../battle";

function record(pgn: string) {
  const board = new Chess();
  board.loadPgn(pgn);
  return buildEvents(board.history({ verbose: true }), "fixture");
}

it("links material and piece activity to exact replay positions without changing the source", () => {
  const moves = flagshipMoves();
  const untouched = JSON.stringify(moves);
  const events = buildEvents(moves, "showcase");
  expect(JSON.stringify(moves)).toBe(untouched);
  expect(events.map((e) => e.material)).toEqual([0, 0, 1, 1, 1, 0, 0, -3, 0]);
  expect(events[5]).toMatchObject({
    schema: "max-chess/analysis/1",
    gameId: "showcase",
    ply: 6,
    before: events[4].after,
    after: moves[5].after,
    lineage: "bn@g8",
    previousPly: 4,
    captured: "wp@e2",
  });
  expect(
    events[1].changes.find((c) => c.origin === "wp@e2")?.next?.roles,
  ).toContain("Attacker");
  expect(buildEvents([], "empty")).toEqual([]);
  expect(() => buildEvents([moves[0], moves[3]], "gap")).toThrow();
});

it("preserves identity across castling, en passant and promotion from custom setups", () => {
  const castle = record(
    '[SetUp "1"]\n[FEN "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"]\n\n1. O-O O-O-O 2. Rf2',
  );
  expect(castle[0].rook).toBe("wr@h1");
  expect(castle[2]).toMatchObject({ lineage: "wr@h1", previousPly: 1 });
  expect(record("1. e4 a6 2. e5 d5 3. exd6").at(-1)).toMatchObject({
    captured: "bp@d7",
    material: 1,
  });
  const promoted = record(
    '[SetUp "1"]\n[FEN "7k/P7/8/8/8/8/8/7K w - - 0 37"]\n\n37. a8=Q+ Kh7 38. Qe4+',
  );
  expect(promoted[2]).toMatchObject({
    lineage: "wp@a7",
    piece: "q",
    check: true,
    material: 9,
  });
});

it("presents a geometric fork as a candidate with a qualification, separately from facts", () => {
  const [fork] = record(
    '[SetUp "1"]\n[FEN "r3k3/8/8/3N4/8/8/8/7K w - - 0 1"]\n\n1. Nc7+',
  );
  expect(fork.attacks).toEqual(["a8", "e8"]);
  expect(fork.observations.find((o) => o.kind === "candidate")).toMatchObject({
    text: expect.stringContaining("fork"),
    counterevidence: expect.any(String),
  });
  expect(
    fork.observations
      .filter((o) => o.kind === "fact")
      .map((o) => o.text)
      .join(),
  ).not.toContain("fork");
});

it("values a captured promoted piece separately from its pawn origin", () => {
  const line = record(
    '[SetUp "1"]\n[FEN "1r5k/P7/8/8/8/8/8/7K w - - 0 37"]\n\n37. a8=Q Rxa8',
  );
  expect(line[0].materialDelta).toBe(8);
  expect(line[1]).toMatchObject({
    captured: "wp@a7",
    capturedPiece: "q",
    materialDelta: -9,
    material: -5,
  });
});

it("rejects contradictory capture and mover metadata even when both position keys match", () => {
  const game = new Chess();
  const move = game.move("e4");
  for (const patch of [{ color: "b" }, { piece: "n" }, { captured: "q" }]) {
    const changed = Object.assign(Object.create(Object.getPrototypeOf(move)), move, patch);
    expect(() => buildEvents([changed], "bad-record")).toThrow(/mismatch at ply 1/);
  }
});
