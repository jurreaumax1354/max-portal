import { Chess, type Color } from "chess.js";
import { expect, it } from "vitest";
import { opponentLabels, studyOpponents } from "../OpponentStudy";
import { analyze } from "../development";

function review(number: number, side: Color, opponent: string, line = "1. e4 d5 2. exd5 Qxd5 3. Nc3") {
  const board = new Chess();
  board.loadPgn(line);
  return analyze({
    id: `game-${number}`,
    number,
    side,
    startFen: new Chess().fen(),
    pgn: `[${side === "w" ? "Black" : "White"} "${opponent}"]\n\n${line}`,
    moves: board
      .history({ verbose: true })
      .map(({ san, color, before }) => ({ san, color, number: Number(before.split(" ")[5]) })),
  });
}

it("groups only explicit PGN labels and swaps the two perspectives when the reviewed color changes", () => {
  const games = [
    review(1, "w", "North"),
    review(2, "b", "North"),
    review(3, "w", "?"),
    review(4, "b", "South"),
  ];
  expect(opponentLabels(games)).toEqual(["North", "South"]);
  const group = studyOpponents(games, 0, "", "North");
  expect(group.games).toEqual([1, 2]);
  expect(group.reviewed.support.map((e) => [e.game, e.move.san])).toEqual([
    ["game-1", "exd5"],
    ["game-2", "Qxd5"],
  ]);
  expect(group.opposing.support.map((e) => [e.game, e.move.san])).toEqual([
    ["game-1", "Qxd5"],
    ["game-2", "exd5"],
  ]);
  expect(group.reviewed.qualifying).toEqual([1]);
  expect(group.opposing.qualifying).toEqual([2]);
});

it("links replies within a single record and excludes missing replies or mate from the denominator", () => {
  const games = [
    review(1, "w", "?", "1. e4 d5 2. exd5"),
    review(2, "w", "?"),
    review(3, "w", "?", "1. f3 e5 2. g4 Qh4#"),
  ];
  const group = studyOpponents(games, 0, "");
  expect(group.opposing).toMatchObject({ answered: 1, forcing: 1 });
  expect(group.opposing.responses[0].reply).toBeUndefined();
  expect(group.reviewed).toMatchObject({ answered: 1, forcing: 0 });
  expect(group.reviewed.responses).toHaveLength(1);
  expect(group.reviewed.responses[0].reply?.move.san).toBe("Nc3");
});

it("limits lens support and counterexamples to the selected structural phase", () => {
  const games = [review(1, "w", "?", "1. Nf3 Nf6 2. Nc3 Nc6 3. e4")];
  const group = studyOpponents(games, 0, "Middlegame");
  expect(group.reviewed.counter.map((e) => e.move.san)).toEqual(["e4"]);
  expect(group.opposing.counter).toEqual([]);
  expect(group.reviewed.support).toEqual([]);
  expect(group.reviewed.qualifying).toEqual([]);
});
