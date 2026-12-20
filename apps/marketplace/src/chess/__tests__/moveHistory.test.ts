import { Chess } from "chess.js";
import { expect, it } from "vitest";
import { redoGroup, undoGroup } from "../moveHistory";

it.each([
  ["ordinary", undefined, "e4"],
  ["capture", "4k3/8/8/4p3/3P4/8/8/4K3 w - - 0 1", "dxe5"],
  ["castling", "4k3/8/8/8/8/8/8/4K2R w K - 0 1", "O-O"],
  ["en passant", "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "exd6"],
  ["underpromotion", "7k/P7/8/8/8/8/8/4K3 w - - 0 1", "a8=R+"],
] as const)("restores exact %s FEN and PGN", (_, fen, san) => {
  const game = new Chess(fen);
  const before = game.fen();
  game.move(san, { strict: true });
  const after = game.fen();
  const pgn = game.pgn();
  const group = undoGroup(game, false);
  expect(game.fen()).toBe(before);
  expect(redoGroup(game, group)).toBe(true);
  expect(game.fen()).toBe(after);
  expect(game.pgn()).toBe(pgn);
});

it("groups a completed practice exchange and rolls back a mismatched second move", () => {
  const game = new Chess();
  const start = game.fen();
  game.move("e4");
  game.move("e5");
  const group = undoGroup(game, true);
  expect(group.map(move => move.san)).toEqual(["e4", "e5"]);
  expect(redoGroup(game, [group[0], { ...group[1], after: start }])).toBe(false);
  expect(game.fen()).toBe(start);
  expect(game.history()).toEqual([]);
  expect(redoGroup(game, group)).toBe(true);
  expect(game.history()).toEqual(["e4", "e5"]);
});
