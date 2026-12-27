import { expect, it } from "vitest";
import {
  games,
  dossier,
  partition,
  probability,
  regression,
} from "../../services/sports-data/twins/quarterback";
import {
  simulate,
  initial,
  valid,
  generic,
} from "../../services/sports-data/twins/gridiron";

it("rejects identity, phase, cutoff and source drift and incomplete seasons", () => {
  for (const patch of [
    { player: "other" },
    { phase: "POST" },
    { date: "2024-01-01" },
    { source: "" },
    { attempts: 31 },
  ])
    expect(() =>
      partition([{ ...games[0], ...patch }, ...games.slice(1)]),
    ).toThrow();
  expect(() => partition(games.slice(1))).toThrow();
  expect(() => partition([...games, games[0]])).toThrow();
  const { train, validation } = partition([...games].reverse());
  expect(train.at(-1)!.date < validation[0].date).toBe(true);
  const d = dossier();
  expect(d.completion.p).toBeCloseTo(203.5 / 327);
  expect(d.completion.validation.observed).toBeCloseTo(307 / 457);
  expect(d.rush.jackknifeSE).toBeGreaterThan(0);
  expect(d.rush.validation.brier).toBeLessThan(d.rush.peer.brier);
  expect(d.finalTest).toBeNull();
});
it("scores known outcomes and abstains on missing ground truth", () => {
  expect(probability(0.5, 2, 3)).toMatchObject({
    brier: 0.25,
    logLoss: Math.log(2),
  });
  expect(regression(5, [3, 9], [2, 6])).toMatchObject({
    mae: 3,
    bias: -1,
    rmse: Math.sqrt(10),
    coverage: 0.5,
  });
  expect(() => regression(0, [], [0, 1])).toThrow();
  expect(() => probability(0.4, 0, 0)).toThrow();
});
it("replays stored inputs, keeps terminal frames and yardage aligned, and responds to rates", () => {
  const saved = JSON.parse(JSON.stringify(initial));
  expect(valid(saved)).toBe(true);
  expect(simulate(saved)).toEqual(simulate(initial));
  expect(() => simulate({ ...saved, seed: 0 })).toThrow();
  expect(() => simulate(saved, { ...generic, rush: NaN })).toThrow();
  expect(simulate(saved, { ...generic, rush: 1 }).action).toBe("Rush");
  expect(simulate(saved, { ...generic, rush: 0 }).action).toBe("Pass");
  expect(simulate({ ...saved, blitz: 1 }).rush).toBeGreaterThan(
    simulate(saved).rush,
  );
  const outcomes = new Set();
  for (let seed = 1; seed <= 80; seed++) {
    const run = simulate({ ...initial, seed });
    expect(run.verified).toBe(true);
    expect(run.frames[0].event).toBe("Snap");
    const end = run.frames.at(-1)!;
    expect(end.event).toBe(run.outcome);
    expect(run.yards).toBe(
      end.event === "Incomplete" ? 0 : end.ball[0] - initial.yard,
    );
    outcomes.add(end.event);
  }
  expect([...outcomes]).toEqual(
    expect.arrayContaining(["Complete", "Incomplete", "Tackle"]),
  );
});
