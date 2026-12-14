import { Chess } from "chess.js";
import { expect, it } from "vitest";
import { developmentWindows, historyFor, lenses, lensOverlap, practiceMove } from "../development";
import { matchEvidence } from "../temporal";

function sample(pgn: string, number = 1) {
  const board = new Chess();
  board.loadPgn(pgn);
  return { ...matchEvidence(board.history({ verbose: true }), `game-${number}`), number };
}

it("separates sparse samples from move frequency and retains game references across windows", () => {
  const games = [
    "1. e4 e5 2. Nf3 Nc6 3. Bc4",
    "1. d4 e5 2. dxe5",
    "1. e4 d5 2. exd5 Nf6 3. Nc3",
    "1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. e3",
  ].map((pgn, i) => sample(pgn, i + 1));
  const windows = developmentWindows(historyFor(games, lenses[0]));
  expect(windows.early).toMatchObject({ games: [1], opportunities: 3, rate: 0 });
  expect(windows.late).toMatchObject({ games: [3, 4], opportunities: 7, rate: 1 / 7 });
  expect(windows.late.support.map((e) => [e.evidence.gameId, e.evidence.ply])).toEqual([["game-3", 3]]);
  expect(windows.change).toBe(14);
  expect(developmentWindows(historyFor(games, lenses[0], "n")).change).toBeNull();
});

it("keeps overlap, unique matches and nonmatches distinct for the selected side", () => {
  const { events } = sample("1. e4 d5 2. exd5 Nf6 3. Nc3 Nxd5 4. Nf3 Nxc3 5. bxc3");
  const overlap = lensOverlap(events, "w", 0, 8);
  expect(overlap.both.map((e) => e.move.san)).toEqual(["exd5"]);
  expect(overlap.secondOnly.map((e) => e.move.san)).toEqual(["bxc3"]);
  expect(overlap.neither.map((e) => e.move.san)).toEqual(["e4", "Nc3", "Nf3"]);
  expect(lensOverlap(events, "b", 0, 8).firstOnly.map((e) => e.move.san)).toEqual(["Nxd5"]);
});

it("tests a legal alternative from the exact source turn without mutating the recorded line", () => {
  const { events } = sample("1. e4 d5 2. exd5");
  const original = events[1];
  const before = new Chess(original.move.before);
  const alternative = practiceMove(original, "e5");
  expect(alternative.after).toBe(before.move("e5").after);
  expect(alternative.replies).toBe(before.moves().length);
  expect(practiceMove(original, "d5").pressure).toBeCloseTo(-original.pressure);
  expect(() => practiceMove(original, "e4")).toThrow();
  expect(original.evidence.after).toBe(events[2].move.before);
  expect(original.move.san).toBe("d5");
});
