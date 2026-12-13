import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { it, expect, beforeAll } from "vitest";
import { seedDossier } from "./sports-dossier.fixture";
import { buildDossier } from "../src/sports-dossier";
import { canonical } from "../src/sports-pregame";
import { sha256 } from "../src/access";
import { sportsApi } from "../src/routes/sports";
import type { Env } from "../src/types";
import { simulate } from "../../../services/sports-data/baseline";
import { scenarios } from "../../../services/sports-data/nfl-scenarios";
const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const db = bindings.DB;
const config = { seed: 42, trials: 1000, version: "nfl-panel-v1" } as const;
let early: string, late: string;
beforeAll(async () => {
  await reset();
  await applyD1Migrations(db, bindings.TEST_MIGRATIONS);
  [early, late] = await seedDossier(db);
});
it("withholds absent play opportunities and incomplete CI at the earlier cutoff", async () => {
  const d = await buildDossier(db, early, config);
  expect(d.teams[0].ci).toBeNull();
  expect(d.teams[0].results.CSP.status).toBe("INSUFFICIENT_EVIDENCE");
  expect(d.observed.excluded.length).toBeGreaterThan(0);
  expect(d.comparisons.every((c) => !c.beneficiary)).toBe(true);
  expect(d.runs.every((r) => r.executedTrials === 0)).toBe(true);
});
it("separates observed source references, measures, interpretations and abstentions", async () => {
  const d = await buildDossier(db, late, config);
  expect(d.observed).not.toHaveProperty("interpretation");
  expect(d.interpretation).toMatch(/Structural conflict/);
  for (const t of d.teams) {
    expect(Object.keys(t.results)).toHaveLength(6);
    expect(t.status).toBe("COMPLETE_RESEARCH");
    for (const r of Object.values(t.results))
      for (const id of r.evidence)
        expect(d.observed.included.some((x) => x.id === id)).toBe(true);
  }
  expect(d.prediction).toMatchObject({
    decision: "abstain",
    modelEligible: false,
    forecast: null,
    dossierId: d.dossierId,
  });
  expect(d.accuracy).toMatchObject({
    gradeEligible: false,
    predictionVersionId: null,
  });
  expect(
    await db
      .prepare(
        "SELECT count(*) FROM sports_predictions WHERE game_id='research'",
      )
      .first("count(*)"),
  ).toBe(0);
});
it("replays the matched rates, preserves assumptions and binds all source versions", async () => {
  const d = await buildDossier(db, late, config);
  expect(await buildDossier(db, late, config)).toEqual(d);
  const [base, pressure, explosive, turnover, missing] = d.runs;
  expect(d.comparisons[0].raw?.values).toEqual([0.75, 0.75, 0.125, 0.125]);
  expect(d.comparisons[0].change).toBe("WEAKER");
  expect(base.outputs[0].rates).toEqual([0.375, 0.375]);
  expect(pressure.outputs[0].rates).toEqual([0.5, 0.5]);
  expect(pressure.assumption).toContain("two-direction means");
  expect(missing.outputs).toEqual([]);
  for (const run of [pressure, explosive, turnover]) {
    const o = run.outputs[0];
    const b = base.outputs.find((x) => x.metric === o.metric)!;
    expect(o.delta).toEqual(o.events.map((n, i) => n - b.events[i]));
    expect(o.delta[0]).toBeGreaterThan(0);
  }
  for (const { fingerprint, ...r } of d.runs) {
    expect(await sha256(canonical(r))).toBe(fingerprint);
    expect(r.sources.snapshotId).toBe(late);
    expect(r.sources.geometryId).toBe(d.geometry.geometryId);
    expect(r.sources.assessments.map((a) => a.id)).toEqual(
      d.teams.map((t) => t.id),
    );
    expect(r.sources.matchingPolicy).toBe(d.matchingPolicy);
  }
  expect(() => scenarios(d.comparisons, d.teams, 1, 10001)).toThrow(RangeError);
  d.teams[0].results.MG.status = "UNAVAILABLE";
  expect(scenarios(d.comparisons, d.teams, 1, 10)[1].outputs).toEqual([]);
});
it("preserves the existing MAX-PREDICT route model, confidence and seeded output", async () => {
  const response = await sportsApi(
    new Request("https://fixture.test/api/sports/predict", {
      method: "POST",
      body: JSON.stringify({ gameId: "research", seed: 42 }),
    }),
    bindings,
  );
  expect(response?.status).toBe(201);
  const { prediction } = (await response!.json()) as { prediction: unknown };
  expect(prediction).toMatchObject({
    modelVersion: "max-predict-baseline-v1",
    confidence: 0.55,
    homeWinProbability: simulate({ leagueId: "league_nfl" }, 10000, 42)
      .homeWinProbability,
  });
});
