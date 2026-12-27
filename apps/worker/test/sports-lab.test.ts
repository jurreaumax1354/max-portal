import { expect, it } from "vitest";
import {
  sportsLab,
  verifiedFixture,
  reconcilePeriod,
} from "../../../portal-os/sports-lab";

it("pins the lead change, assisted points and exchange result to the same replay", () => {
  const game = sportsLab().games[0];
  expect(game.moments.filter((m) => m.leadChange)).toEqual([
    expect.objectContaining({
      ref: "SYN-001-PLAYS#4",
      margin: 1,
      unanswered: 5,
    }),
  ]);
  expect(game.gem).toMatchObject({ assist: "Ren", assistedPoints: 7 });
  expect(game).toMatchObject(verifiedFixture());
  expect(game).toMatchObject({ homeScore: 88, awayScore: 84, winner: "HOME" });
});

it("rejects disagreeing finals, out-of-order plays and invalid clocks", () => {
  const fixture: Parameters<typeof reconcilePeriod>[0] = {
    id: "trial",
    home: "A",
    away: "B",
    opening: [0, 0],
    seed: 1,
    plays: [["01:30", "HOME", 2, "Lee"]],
    box: [0, 2],
  };
  expect(() => reconcilePeriod(fixture)).toThrow("Unverified final");
  fixture.plays.push(["01:45", "AWAY", 3, "Ray"]);
  expect(() => reconcilePeriod(fixture)).toThrow("Ambiguous play");
  fixture.plays[0][0] = "01:60";
  expect(() => reconcilePeriod(fixture)).toThrow("Invalid clock");
});

it("scores each fixed simulation against its own result and includes losses in calibration", () => {
  const lab = sportsLab();
  expect(lab).toEqual(sportsLab());
  const [a, b] = lab.games.map((g) => g.forecast.homeWinProbability);
  expect(lab.calibration.observed).toBe(0.5);
  expect(lab.calibration.gap).toBeCloseTo(Math.abs((a + b) / 2 - 0.5));
  expect(lab.calibration.meanBrier).toBeCloseTo(((1 - a) ** 2 + b ** 2) / 2, 3);
});
