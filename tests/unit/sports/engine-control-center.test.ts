import { expect, test, vi } from "vitest";
import { fingerprint } from "../../../services/sports-data/nfl-comparison";
import {
  comparable,
  EngineRegistry,
  OfflineOperations,
  measure,
  type Engine,
  type Adapter,
  type Final,
  type Snapshot,
} from "../../../services/sports-accuracy/control-center/operations";
import { controlCenterDemo } from "../../../services/sports-accuracy/control-center/demo";

const date = (day: number) => new Date(Date.UTC(2090, 0, day)).toISOString();
const make = (id: string, version = "v1"): Engine => ({
  id,
  version,
  name: id,
  owner: "fixture",
  description: "Fixture",
  classification: "CANDIDATE",
  market: "GAME_SCORE",
  leagues: ["NFL"],
  mode: "OFFLINE_FIXTURE",
  source: "fixture",
  inputs: "snapshot",
  confidence: "simulated",
  output: "score",
  abstains: "missing evidence",
  registeredBy: "fixture",
  release: "test",
});
const home = make("home"),
  away = make("away"),
  v2 = make("home", "v2");
const run = (
  e: Engine,
  snapshotId: string,
  intent: "PREGAME" | "REPLAY" = "PREGAME",
) => ({ engineId: e.id, version: e.version, snapshotId, intent });
const homePick: Adapter = () => ({
  kind: "PREDICTION",
  home: 24,
  away: 17,
  pHome: 0.75,
  explanation: "Fixture",
});
const awayPick: Adapter = () => ({
  kind: "PREDICTION",
  home: 17,
  away: 24,
  pHome: 0.25,
  explanation: "Fixture",
});
const makeSnapshot = (i: number): Snapshot => ({
  event: "event-" + i,
  origin: "SYNTHETIC",
  league: "NFL",
  kickoff: date(4),
  cutoff: date(3),
  observedAt: date(1),
  references: ["fixture://source/" + i],
  features: { name: "fixture" },
});
const makeFinal = (s: Snapshot): Final => ({
  event: s.event,
  league: s.league,
  kickoff: s.kickoff,
  origin: s.origin,
  finalizedAt: date(5),
  source: "fixture://results",
  home: 20,
  away: 17,
  close: {
    kind: "PREGAME_CLOSE",
    source: "fixture://closing",
    quotedAt: date(3),
    homeHandicap: -3,
  },
});
const query = (engine: Engine) => ({
  engineId: engine.id,
  version: engine.version,
  league: "NFL" as const,
  market: "GAME_SCORE" as const,
  origin: "SYNTHETIC" as const,
  from: date(1),
  until: date(6),
  asOf: date(7),
});
async function fixture(
  options: {
    engines?: Engine[];
    adapters?: Adapter[];
    permits?: Engine[];
    snapshots?: Snapshot[];
  } = {},
) {
  let now = date(2);
  const registry = new EngineRegistry();
  const {
    engines = [home, away, v2],
    adapters = [homePick, awayPick, awayPick],
    permits = engines,
    snapshots = [makeSnapshot(0)],
  } = options;
  engines.forEach((e) => registry.register(e));
  const ids = await Promise.all(snapshots.map(fingerprint));
  const ops = new OfflineOperations(
    registry,
    engines.map((e, i) => ({
      engineId: e.id,
      version: e.version,
      adapter: adapters[i],
    })),
    ids,
    permits.map((e) => run(e, "")),
    () => now,
  );
  return {
    registry,
    ops,
    ids,
    snapshots,
    set: (t: string) => {
      now = t;
    },
  };
}

test("immutable release keys and independent history, with comparisons limited to common evidence", async () => {
  const {
    registry,
    ops,
    ids: [id, id2],
    snapshots: [s, t],
  } = await fixture({ snapshots: [makeSnapshot(0), makeSnapshot(1)] });
  expect(() => registry.register(home)).toThrow(/duplicate/);
  expect(() =>
    registry.register({ ...home, version: "v3", owner: "other" }),
  ).toThrow(/owner/);
  const copy = registry.list();
  copy.length = 0;
  expect(registry.list()).toHaveLength(3);
  const a = await ops.evaluate(run(home, id), s);
  const b = await ops.evaluate(run(away, id), s);
  const c = await ops.evaluate(run(v2, id), s);
  const d = await ops.evaluate(run(home, id2), t);
  expect(new Set([a.id, b.id, c.id, d.id]).size).toBe(4);
  expect(comparable(a, b)).toBe(true);
  expect(comparable(a, d)).toBe(false);
  expect(measure(ops.history(), query(home)).opportunities).toBe(2);
  expect(measure(ops.history(), query(v2)).opportunities).toBe(1);
});

test("permissions, unsupported release, and provenance guards run before adapters", async () => {
  const adapter = vi.fn(homePick);
  const retired = { ...v2, classification: "RETIRED" as const };
  const {
    ops,
    ids: [id],
    snapshots: [s],
  } = await fixture({
    engines: [home, away, retired],
    adapters: [adapter, adapter, adapter],
    permits: [home, retired],
  });
  await expect(ops.evaluate(run(away, id), s)).rejects.toThrow(
    "not authorized",
  );
  await expect(ops.evaluate(run(retired, id), s)).rejects.toThrow(
    "not authorized",
  );
  await expect(
    ops.evaluate(run({ ...home, version: "other" }, id), s),
  ).rejects.toThrow("not authorized");
  await expect(
    ops.evaluate(run(home, id), {
      ...s,
      references: ["fixture://replacement"],
    }),
  ).rejects.toThrow("provenance");
  await expect(
    ops.evaluate(run(home, id), { ...s, origin: "REAL_WORLD" }),
  ).rejects.toThrow("provenance");
  expect(adapter).not.toHaveBeenCalled();
});

test("missing inputs abstain; an isolated adapter failure does not prevent another engine", async () => {
  const {
    ops,
    ids: [id],
    snapshots: [s],
  } = await fixture({
    adapters: [
      () => {
        throw Error("private reason");
      },
      awayPick,
      (input) =>
        input.features.missing === undefined
          ? { kind: "ABSTAIN", explanation: "No input" }
          : homePick(input),
    ],
  });
  const a = await ops.evaluate(run(home, id), s);
  const b = await ops.evaluate(run(away, id), s);
  const c = await ops.evaluate(run(v2, id), s);
  expect(a).toMatchObject({ status: "FAILED", output: { kind: "ABSTAIN" } });
  expect(JSON.stringify(a)).not.toContain("private reason");
  expect(b.output.kind).toBe("PREDICTION");
  expect(c.output).toEqual({ kind: "ABSTAIN", explanation: "No input" });
});

test("rejects cutoff equality and executions crossing the cutoff during adapter work", async () => {
  const f = await fixture({
    adapters: [
      () => {
        f.set(date(3));
        return {
          kind: "PREDICTION",
          home: 1,
          away: 2,
          pHome: null,
          explanation: "fixture",
        };
      },
      awayPick,
      awayPick,
    ],
  });
  await expect(
    f.ops.evaluate(run(home, f.ids[0]), f.snapshots[0]),
  ).rejects.toThrow("crossed");
  await expect(
    f.ops.evaluate(run(away, f.ids[0]), f.snapshots[0]),
  ).rejects.toThrow("window");
  const archived = await f.ops.evaluate(
    run(away, f.ids[0], "REPLAY"),
    f.snapshots[0],
  );
  expect(archived.intent).toBe("REPLAY");
  expect(f.ops.history().receipts).toHaveLength(1);
  expect(measure(f.ops.history(), query(away)).opportunities).toBe(0);
});

test("independent score, Brier and ATS metrics; corrections are separate and historical as-of remains reproducible", async () => {
  const { ops, ids, snapshots, set } = await fixture({
    snapshots: Array.from({ length: 10 }, (_, i) => makeSnapshot(i)),
  });
  for (const [i, s] of snapshots.entries()) {
    await ops.evaluate(run(home, ids[i]), s);
    await ops.evaluate(run(away, ids[i]), s);
  }
  const original = ops.history().receipts[0];
  const copy = ops.history();
  copy.receipts.length = 0;
  expect(ops.history().receipts).toHaveLength(20);
  set(date(5));
  for (const s of snapshots) await ops.recordFinal(makeFinal(s));
  const asOf = { ...query(home), asOf: date(5) };
  const before = measure(ops.history(), asOf);
  expect(before).toMatchObject({
    graded: 10,
    brier: 0.0625,
    marginError: 4,
    scoreError: 2,
    straightUp: { wins: 10 },
    ats: { wins: 0, losses: 0, pushes: 10 },
  });
  expect(measure(ops.history(), query(away))).toMatchObject({
    brier: 0.5625,
    straightUp: { losses: 10 },
  });
  expect(
    measure(ops.history(), { ...asOf, origin: "REAL_WORLD" }),
  ).toMatchObject({ opportunities: 0, brier: null, ats: null });
  set(date(6));
  await expect(
    ops.recordFinal({ ...makeFinal(snapshots[0]), home: 27 }),
  ).rejects.toThrow("reason");
  const correction = await ops.recordFinal({
    ...makeFinal(snapshots[0]),
    home: 27,
    correctionReason: "Fixture correction",
  });
  await ops.annotate(original.id, "Historical interpretation amended");
  expect(ops.history().receipts[0]).toEqual(original);
  expect(correction.supersedes).toBe(ops.history().outcomes[0].id);
  expect(ops.history().outcomes[0].home).toBe(20);
  expect(measure(ops.history(), asOf)).toEqual(before);
  expect(measure(ops.history(), query(home)).ats).toEqual({
    wins: 1,
    losses: 0,
    pushes: 9,
  });
});

test("the actual fixture adapters reproduce without publishing low-sample metrics", async () => {
  const view = await controlCenterDemo();
  expect(await controlCenterDemo()).toEqual(view);
  const [a, b, c] = view.history.receipts.sort((x, y) =>
    x.engineId.localeCompare(y.engineId),
  );
  expect([a.engineId, b.engineId, c.engineId]).toEqual([
    "neutral-baseline",
    "nfl-reconstruction",
    "sports-desk",
  ]);
  expect(comparable(a, b)).toBe(true);
  expect(comparable(a, c)).toBe(false);
  expect(c.output.kind).toBe("ABSTAIN");
  expect(
    measure(view.history, {
      ...query(home),
      engineId: a.engineId,
      version: a.version,
    }),
  ).toMatchObject({ brier: null, straightUp: null });
});
