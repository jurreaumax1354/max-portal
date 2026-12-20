import { Chess } from "chess.js";
import { expect, it } from "vitest";
import { claimReason, describeResult, draw, ending, finish, recordMove } from "../match";

it("allows play past a claim but ends on the fifth encounter", () => {
  const game = new Chess();
  for (let n = 1; n <= 4; n++) {
    for (const move of ["Nf3","Nf6","Ng1","Ng8"]) game.move(move);
    recordMove(game);
    if (n === 2) expect(claimReason(game)).toBe("threefold repetition");
    if (n < 4) expect(describeResult(game)).toBe("");
  }
  expect(game.getHeaders().Result).toBe(draw);
  expect(ending(game)?.reason).toBe("Fivefold repetition");
});

it("distinguishes move count claims, automatic draws and mate on move 75", () => {
  const game = new Chess("7k/8/8/8/8/8/8/KQ6 w - - 100 51");
  expect(claimReason(game)).toBe("50 moves");
  expect(ending(game)).toBeUndefined();
  game.load("7k/8/8/8/8/8/8/KQ6 w - - 150 76");
  expect(ending(game)?.reason).toBe("75 moves");
  game.load("7k/5Q2/6K1/8/8/8/8/8 w - - 149 76");
  game.move("Qg7#");
  expect(ending(game)?.result).toBe("1-0");
});

it("round trips resignation, SAN and position through PGN", () => {
  const game = new Chess();
  game.move("e4");
  finish(game, "1-0", "Resignation");
  const restored = new Chess();
  restored.loadPgn(game.pgn());
  expect(describeResult(restored)).toContain("Resignation — White wins");
  expect(restored.fen()).toBe(game.fen());
  expect(restored.history()).toEqual(["e4"]);
});
