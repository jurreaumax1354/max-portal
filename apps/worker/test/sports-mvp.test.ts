import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../src/index";
import { runScheduledSportsJob } from "../src/scheduled";
import { NflDataProvider } from "../../../services/sports-data/providers/nfl";
import { SportsDataWriteRepository } from "../../../services/sports-data/repository";
import { SAMPLE_NFL_SEED_PAYLOAD } from "../../../services/sports-data/seed";
import type { Env } from "../src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const auth = { Authorization: "Bearer synthetic-test-token", "Content-Type": "application/json" };
async function request(path: string, init: RequestInit = {}) {
  const ctx = createExecutionContext();
  const res = await worker.fetch(new Request(`https://portal.test${path}`, { ...init, headers: { ...auth, ...init.headers } }), bindings, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}
const gameId = "nfl_mvp_future";
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  const feed = { ...SAMPLE_NFL_SEED_PAYLOAD, games: [{ externalId: "mvp_future", homeTeamExternalId: "kc", awayTeamExternalId: "buf", kickoffIso: "2099-12-13T20:20:00Z", state: "scheduled" }] };
  await new NflDataProvider(new SportsDataWriteRepository(bindings.DB)).ingest(feed);
});
describe("MAX-SPORTS MVP lifecycle", () => {
  it("ingests, forecasts with replay inputs, retains versions, settles and reports accuracy", async () => {
    const games = await request("/api/sports/games");
    expect(games.status).toBe(200);
    expect((await games.json() as { games: { id: string }[] }).games.some(game => game.id === gameId)).toBe(true);
    const predict = () => request("/api/sports/predict", { method: "POST", body: JSON.stringify({ gameId, seed: 123 }) });
    const first = await predict(); expect(first.status).toBe(201);
    const a = (await first.json() as { prediction: { id: string; simulationId: string; homeWinProbability: number; projectedSpread: number } }).prediction;
    const second = await predict(); expect(second.status).toBe(201);
    const b = (await second.json() as { prediction: typeof a }).prediction;
    expect(b.homeWinProbability).toBe(a.homeWinProbability);
    const sim = await bindings.DB.prepare("SELECT runs,seed,score_variance,algorithm_version FROM sports_simulations WHERE id=?").bind(a.simulationId).first<{ runs: number; seed: number; score_variance: number; algorithm_version: string }>();
    expect(sim).toMatchObject({ runs: 10000, seed: 123, algorithm_version: "neutral-baseline-v1" });
    expect(sim!.score_variance).toBeGreaterThan(0);
    expect((await (await request(`/api/sports/history?gameId=${gameId}`)).json() as { predictions: unknown[] }).predictions).toHaveLength(2);
    await expect(bindings.DB.prepare("UPDATE sports_predictions SET projected_total=0 WHERE id=?").bind(a.id).run()).rejects.toThrow();
    await expect(bindings.DB.prepare("DELETE FROM sports_simulations WHERE id=?").bind(a.simulationId).run()).rejects.toThrow();
    await bindings.DB.prepare("UPDATE sports_games SET status='final',home_score=27,away_score=24 WHERE id=?").bind(gameId).run();
    const result = await runScheduledSportsJob("test", { DB: bindings.DB });
    expect(result.errors).toEqual([]); expect(result.settledRecords).toBe(2);
    const accuracy = await (await request("/api/sports/accuracy")).json() as { sampleSize: number; meanBrierScore: number; calibrationCurve: unknown[] };
    expect(accuracy.sampleSize).toBe(2); expect(accuracy.meanBrierScore).toBeGreaterThan(0); expect(accuracy.calibrationCurve).toHaveLength(1);
    expect((await predict()).status).toBe(409);
    const logs = await bindings.DB.prepare("SELECT event_type FROM sports_governance_log WHERE entity_id IN (?, ?, ?)").bind(a.id, b.id, a.simulationId).all<{ event_type: string }>();
    expect(logs.results.map(row => row.event_type)).toContain("prediction.superseded");
  });
});
