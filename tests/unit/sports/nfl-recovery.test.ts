import { expect, test } from "vitest";
import { matchup, approvals, stamp } from "./nfl-recovery.fixture";
import {
  reconstructNfl,
  verifyReconstruction,
} from "../../../services/sports-data/nfl-pregame-reconstruction";
import {
  compareClosingLine,
  type ClosingLine,
  type FinalResult,
} from "../../../services/sports-accuracy/nfl-closing-benchmark";

test("replays 10,000 deterministic trials and responds to opponent evidence", async () => {
  const a = matchup(),
    b = matchup("strong");
  const first = await reconstructNfl(a, await approvals(a), 42);
  const other = await reconstructNfl(b, await approvals(b), 42);
  expect(first).toEqual(await reconstructNfl(a, await approvals(a), 42));
  expect(first).toMatchObject({
    trials: 10000,
    kind: "RETROSPECTIVE",
    issuedAt: null,
    decision: "RECONSTRUCTED",
  });
  expect(first.projection!.homeMargin).toBeGreaterThan(0);
  expect(other.projection!.homeMargin).toBeLessThan(0);
  expect(other.projection!.winner).toBe("strong");
  const { home, away, tied } = first.projection!.distribution.outcomes;
  expect(home + away + tied).toBe(10_000);
  expect(first.projection!.modelConfidence).toBe(home / 10_000);
  expect(first.projection!.modelConfidence).not.toBe(
    other.projection!.modelConfidence,
  );
  expect(first.projection!.calibratedConfidence).toBeNull();
  expect(await verifyReconstruction(first)).toBe(true);
  expect(await verifyReconstruction({ ...first, seed: 43 })).toBe(false);
});

test.each([
  "late",
  "stale",
  "postgame correction",
  "target score",
  "unknown field",
  "duplicate",
  "conflict",
  "cross-side conflict",
  "unqualified",
  "expired approval",
  "real rights absent",
  "schedule after cutoff",
] as const)("abstains before simulation: %s", async (mode) => {
  const input = matchup();
  const row = input.periods[0];
  const s = input.schedule;
  switch (mode) {
    case "late":
      row.received = s.kickoff;
      break;
    case "stale":
      row.expires = input.cutoff;
      break;
    case "postgame correction":
      row.published = s.kickoff;
      row.received = stamp(19);
      break;
    case "target score":
      row.event = s.game;
      break;
    case "unknown field":
      Object.assign(input.schedule, { homeScore: 21 });
      break;
    case "duplicate":
      input.periods.splice(1, 2, structuredClone(row), structuredClone(row));
      break;
    case "conflict":
      input.periods.push({ ...row, revision: "2" });
      break;
    case "cross-side conflict":
      input.periods[3].event = row.event;
      break;
    case "real rights absent":
      input.scope = "LICENSED_RESEARCH";
      break;
    case "schedule after cutoff":
      s.received = s.kickoff;
      break;
  }
  const registry = await approvals(input);
  if (mode === "unqualified") row.scored[0] += 4;
  if (mode === "expired approval")
    for (const receipt of registry.values()) receipt.validUntil = input.cutoff;
  const result = await reconstructNfl(input, registry, 42);
  expect(result.decision).toBe("ABSTAIN");
  expect(result.projection).toBeNull();
});

test("market evaluator matches Vegas sign, grades wins/losses/pushes and leaves model intact", async () => {
  const input = matchup(),
    { game, home, away, kickoff } = input.schedule;
  const result = await reconstructNfl(input, await approvals(input), 42);
  const identity = { game, home, away, kickoff, scope: input.scope };
  const line: ClosingLine = {
    ...identity,
    kind: "PREGAME_CLOSE",
    book: "fixture",
    reference: "closing-1",
    homeSpread: -3,
    quotedAt: stamp(17),
    receivedAt: stamp(18),
  };
  const final: FinalResult = {
    ...identity,
    status: "FINAL",
    reference: "final-1",
    finalizedAt: stamp(19),
    homeScore: 24,
    awayScore: 17,
  };
  const b = JSON.stringify(result);
  expect(await compareClosingLine(result, line, final)).toMatchObject({
    selection: "HOME",
    cover: "HOME",
    actualEdge: 4,
    grade: "WIN",
  });
  expect(
    await compareClosingLine(result, line, { ...final, homeScore: 20 }),
  ).toMatchObject({ cover: "PUSH", grade: "PUSH" });
  expect(
    await compareClosingLine(result, line, { ...final, homeScore: 19 }),
  ).toMatchObject({ cover: "AWAY", grade: "LOSS" });
  expect(await compareClosingLine(result, line)).toMatchObject({
    cover: null,
    grade: null,
  });
  expect(
    await compareClosingLine(result, { ...line, homeSpread: -17.5 }, final),
  ).toMatchObject({ selection: "AWAY", cover: "AWAY", grade: "WIN" });
  const abstention = await reconstructNfl(
    { ...input, periods: [] },
    await approvals(input),
    42,
  );
  expect(await compareClosingLine(abstention, line, final)).toMatchObject({
    selection: null,
    cover: "HOME",
    grade: null,
  });
  await expect(
    compareClosingLine(result, { ...line, quotedAt: kickoff }, final),
  ).rejects.toThrow("closing line");
  await expect(
    compareClosingLine(result, { ...line, scope: "LICENSED_RESEARCH" }, final),
  ).rejects.toThrow("closing line");
  await expect(
    compareClosingLine(result, line, { ...final, game: "different" }),
  ).rejects.toThrow("final result");
  await expect(
    compareClosingLine({ ...result, seed: 43 }, line, final),
  ).rejects.toThrow("digest");
  expect(JSON.stringify(result)).toBe(b);
});
