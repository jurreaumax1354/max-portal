import { Chess, type Color } from "chess.js";
import { describe, expect, it } from "vitest";
import { analyze, compare, historyFor, lenses, roles, signatures, version } from "../development";

function record(number: number, pgn: string, side: Color = "w") {
  const game = new Chess();
  game.loadPgn(pgn);
  const history = game.history({ verbose: true });
  return {
    id: `test-${number}`,
    number,
    side,
    pgn,
    startFen: history[0].before,
    moves: history.map((m) => ({ color: m.color, san: m.san, number: Number(m.before.split(" ")[5]) })),
  };
}

describe("development evidence", () => {
  it("compares matching positions and reports different choices without combining lineages", () => {
    const a = analyze(record(1, '[Black "North"]\n\n1. e4 e5 2. Nf3 Nc6 1-0'));
    const b = analyze(record(2, "1. e4 e5 2. Bc4 Nc6 0-1"));
    expect([a.opponent, a.outcome, b.outcome]).toEqual(["North", "Win", "Loss"]);
    expect(compare(a, b).same[1].map((e) => [e.game, e.lineage, e.move.san])).toEqual([
      ["test-1", "wn@g1", "Nf3"],
      ["test-2", "wb@f1", "Bc4"],
    ]);
    expect(historyFor([a, b], roles[0]).rows.map((r) => r.support.map((e) => e.move.san))).toEqual([
      ["Nf3"],
      ["Bc4"],
    ]);
    const knight = historyFor([a, b], roles[0], "n");
    expect(knight.rows.map((row) => row.rate)).toEqual([1, null]);
    expect(a.turns[1].targets).toContain("e5");
    expect(b.turns[1].targets).toContain("f7");
  });
  it("separates sparse games, contradictory history and transitions without assuming stable identity", () => {
    const games = [
      "1. e4 e5 2. Nf3 Nc6 3. Bc4",
      "1. d4 d5 2. c4 e6 3. Nc3",
      "1. e4 d5 2. exd5 Nf6 3. Nc3",
      "1. d4 e5 2. dxe5 Nc6 3. Nf3",
    ].map((p, i) => analyze(record(i, p)));
    const sparse = analyze(record(5, "1. e4 d5 2. exd5"));
    expect(historyFor([...games.slice(0, 2), sparse], lenses[0])).toMatchObject({
      sample: 2,
      state: "Insufficient evidence",
    });
    const trend = historyFor(games, lenses[0]);
    expect(trend).toMatchObject({ state: "Emerging", contradictory: true, count: 2, version });
    expect(trend.rows[2].support[0]).toMatchObject({ game: "test-2", ply: 3, fullmove: 2, move: { san: "exd5" } });
    expect(trend.rows[2].counter.map((e) => e.move.san)).toEqual(["e4", "Nc3"]);
    expect(historyFor([...games].reverse(), lenses[0]).state).toBe("Declining");
    expect(historyFor([games[0], games[2], games[1], games[3]], signatures[0]).state).toContain("Mixed");
    expect(historyFor(games, signatures[2]).sample).toBe(4);
  });
  it("follows en passant victims, castling rooks and promoted pieces from custom move numbers", () => {
    const ep = analyze(record(1, "1. e4 a6 2. e5 d5 3. exd6"));
    expect(ep.events[4]).toMatchObject({ captured: "bp@d7", lineage: "wp@e2" });
    const castle = analyze(
      record(2, '[SetUp "1"]\n[FEN "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"]\n\n1. O-O O-O-O 2. Rf2'),
    );
    expect(castle.events[0].rook).toBe("wr@h1");
    expect(castle.turns[1].lineage).toBe("wr@h1");
    const source = record(3, '[SetUp "1"]\n[FEN "7k/P7/8/8/8/8/8/7K w - - 0 37"]\n\n37. a8=Q+ Kh7 38. Qe4+');
    const game = analyze({ ...source, pgn: undefined });
    expect(game.turns[1]).toMatchObject({
      fullmove: 38,
      lineage: "wp@a7",
      move: { piece: "q", before: game.events[1].move.after },
    });
    expect(new Chess(game.turns[1].move.before).move("Qe4+").after).toBe(game.turns[1].move.after);
    source.moves[0].number = 1;
    expect(() => analyze(source)).toThrow();
  });
  it("normalizes pressure by reviewed side and excludes unobserved opportunities", () => {
    const a = analyze(record(1, "1. e4 e5 2. Nf3"));
    const b = analyze(record(2, "1. e4 e5 2. Nf3", "b"));
    expect(b.turns.map((e) => e.move.san)).toEqual(["e5"]);
    expect(b.turns[0].pressure).toBeCloseTo(-a.events[1].pressure);
    expect(historyFor([a, b], signatures[7]).rows.map((r) => r.rate)).toEqual([null, null]);
  });
});
