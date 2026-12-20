import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { competitionRecord, readCompetitionRecord } from "../competitionRecord";
import { buildEvents } from "../events";
import { replayFacts } from "../ReplayFacts";

describe("portable unofficial brackets", () => {
  const players = ["Alpha", "Bravo", "Charlie", "Delta"];
  it.each([
    { winners: [null, null], champion: null },
    { winners: ["Alpha", null], champion: null },
    { winners: ["Alpha", "Delta"], champion: "Delta" },
  ])("restores an exported bracket at any stage", ({ winners, champion }) => {
    expect(readCompetitionRecord(JSON.stringify(competitionRecord(players, winners, champion))))
      .toEqual({ players, winners, champion });
  });
  it("rejects claimed authority, fabricated entrants and winners outside their fixtures", () => {
    const record = competitionRecord(players, ["Alpha", "Delta"], "Alpha")!;
    const invalid = [
      { ...record, authority: "official" },
      { ...record, final: { pairing: ["Alpha", "Charlie"], winner: "Charlie" } },
      { ...record, final: { ...record.final, winner: "Bravo" } },
      { ...record, semifinals: [{ pairing: ["Alpha", "Bravo"], winner: "Delta" }, record.semifinals[1]] },
      { ...record, semifinals: [record.semifinals[0], { pairing: ["ALPHA", "Delta"], winner: "Delta" }] },
    ];
    for (const input of invalid) expect(() => readCompetitionRecord(JSON.stringify(input))).toThrow();
  });
});

describe("replay facts", () => {
  it("uses only the selected prefix and counts combined move events", () => {
    const board = new Chess();
    board.loadPgn("1. e4 d5 2. exd5 Qxd5 3. Bb5+ Qxb5 *");
    const events = buildEvents(board.history({ verbose: true }), "fixture");
    expect(replayFacts(events, 2)).toEqual({
      w: { moves: 1, captures: 0, checks: 0, promotions: 0 },
      b: { moves: 1, captures: 0, checks: 0, promotions: 0 },
    });
    expect(replayFacts(events, 6)).toEqual({
      w: { moves: 3, captures: 1, checks: 1, promotions: 0 },
      b: { moves: 3, captures: 2, checks: 0, promotions: 0 },
    });
    const promotion = new Chess("3r3k/4P3/8/8/8/8/8/K7 w - - 0 1");
    promotion.move("exd8=Q+");
    expect(replayFacts(buildEvents(promotion.history({ verbose: true }), "fixture"), 1).w)
      .toEqual({ moves: 1, captures: 1, checks: 1, promotions: 1 });
  });
});
