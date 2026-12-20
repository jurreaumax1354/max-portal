import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { competitionRecord } from "../competitionRecord";
import { replayPgn } from "../replayArchive";
import { selectDoctrineMove } from "../maxChessDoctrine";
import { isPracticeDepth } from "../practice";

describe("local programme workflows", () => {
  it("returns legal opponent replies for both offered search depths", () => {
    const game = new Chess();
    game.move("e4");
    for (const depth of [1, 2]) {
      const reply = selectDoctrineMove(game.fen(), depth);
      expect(isPracticeDepth(depth)).toBe(true);
      expect(game.moves()).toContain(reply);
    }
    for (const invalid of [0, 3, 1.2, "2", null]) expect(isPracticeDepth(invalid)).toBe(false);
  });

  it("exports an anonymous PGN with the same position and verified result", () => {
    const game = new Chess();
    game.loadPgn('[White "Do not publish"]\n\n1. f3 e5 2. g4 Qh4# 0-1');
    const pgn = replayPgn(game.history({ verbose: true }))!;
    const copy = new Chess();
    copy.loadPgn(pgn);
    expect(copy.fen()).toBe(game.fen());
    expect(copy.getHeaders().Result).toBe("0-1");
    expect(pgn).not.toContain("Do not publish");
  });

  it("keeps FEN starts and rejects discontinuous or contradictory replays", () => {
    const game = new Chess("7k/5Q2/6K1/8/8/8/8/8 w - - 0 1");
    const move = game.move("Qg7#");
    const copy = new Chess();
    copy.loadPgn(replayPgn([move])!);
    expect(copy.fen()).toBe(game.fen());
    expect(() => replayPgn([move, move])).toThrow(/discontinuous/);
    expect(() => replayPgn([{ ...move, after: move.before }])).toThrow(/does not match/);
  });

  it("does not attribute an off-board result from the move record", () => {
    const game = new Chess();
    game.loadPgn("1. e4 e5 1-0");
    const copy = new Chess();
    copy.loadPgn(replayPgn(game.history({ verbose: true }))!);
    expect(copy.getHeaders().Result).toBe("*");
  });

  it("marks manually entered tournament results unofficial and excludes stale winners", () => {
    const players = ["A", "B", "C", "D"];
    expect(competitionRecord(players, ["B", "D"], "A")).toMatchObject({
      authority: "manual-unverified", final: { pairing: ["B", "D"], winner: null },
    });
    expect(competitionRecord(players, ["C", "D"], "D")).toMatchObject({
      semifinals: [{ winner: null }, { winner: "D" }], final: null,
    });
  });
});
