import { applyD1Migrations, createExecutionContext, createScheduledController, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import { receiptFreshness, runLeagueIngestion, scheduledRoute } from "../src/sports-ingestion";
import type { Env } from "../src/types";
import { NflDataProvider } from "../../../services/sports-data/providers/nfl";
import { SportsDataWriteRepository } from "../../../services/sports-data/repository";
import { SAMPLE_NBA_SEED_PAYLOAD, SAMPLE_NFL_SEED_PAYLOAD } from "../../../services/sports-data/seed";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const config = () => ({ ...bindings, ENV: "production", ENVIRONMENT: "production", PROJECT_ORCHESTRATION_ENABLED: "false", RESEARCH_RUNTIME_ENABLED: "false", SPORTS_NFL_CRON: "*/5 * * * *", SPORTS_NBA_CRON: "1-59/5 * * * *", NFL_FEED_URL: "https://feed.test/nfl", NBA_FEED_URL: "https://feed.test/nba", NFL_FEED_SOURCE_ID: "nfl-fixture", NBA_FEED_SOURCE_ID: "nba-fixture" });
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
beforeEach(async () => {
  await bindings.DB.batch([
    bindings.DB.prepare("DELETE FROM sports_ingestion_state"),
    bindings.DB.prepare("DELETE FROM sports_games"),
    bindings.DB.prepare("DELETE FROM staff_login_attempts"),
  ]);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function tick(cron: string, scheduledTime: number, cfg = config()) {
  const ctx = createExecutionContext();
  await worker.scheduled(createScheduledController({ cron, scheduledTime }), cfg, ctx);
  await waitOnExecutionContext(ctx);
}

describe("isolated sports schedules", () => {
  it("routes each league independently and leaves Portal jobs untouched", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => new Response(JSON.stringify(String(input).includes("nfl") ? SAMPLE_NFL_SEED_PAYLOAD : SAMPLE_NBA_SEED_PAYLOAD), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await bindings.DB.prepare("INSERT INTO staff_login_attempts(id,source_hash,created_at) VALUES('old','fixture',0)").run();
    const now = Date.now();
    await tick("*/5 * * * *", now);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/nfl");
    expect(await bindings.DB.prepare("SELECT id FROM staff_login_attempts WHERE id='old'").first()).not.toBeNull();
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS n FROM sports_games WHERE league_id='league_nba'").first<{ n: number }>())!.n).toBe(0);
    await tick("1-59/5 * * * *", now);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain("/nba");
    await tick("*/5 * * * *", now);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await tick("42 * * * *", now);
    expect(await bindings.DB.prepare("SELECT id FROM staff_login_attempts WHERE id='old'").first()).not.toBeNull();
    const states = await bindings.DB.prepare("SELECT league,last_status,last_success_at FROM sports_ingestion_state ORDER BY league").all<{ league: string; last_status: string; last_success_at: string | null }>();
    expect(states.results.map(row => [row.league, row.last_status, !!row.last_success_at])).toEqual([["NBA", "success", true], ["NFL", "success", true]]);
    const ctx = createExecutionContext();
    const response = await worker.fetch(new Request("https://portal.test/api/sports/operations", { headers: { Authorization: "Bearer synthetic-test-token" } }), { ...config(), SPORTS_NFL_FRESHNESS_SECONDS: "120" }, ctx);
    await waitOnExecutionContext(ctx);
    expect(response.status).toBe(200);
    const snapshot = await response.json() as { providers: Array<{ league: string; ingestion: { status: string; receiptFreshness: string; lastSuccessAt: string | null } }> };
    expect(snapshot.providers.find(item => item.league === "NFL")?.ingestion).toMatchObject({ status: "success", receiptFreshness: "within-target", lastSuccessAt: expect.any(String) });
    expect(snapshot.providers.find(item => item.league === "NBA")?.ingestion.receiptFreshness).toBe("unknown");
  });

  it("rejects ambiguous schedules and reserves the Portal tick for Portal jobs", async () => {
    expect(scheduledRoute("* * * * *", { SPORTS_NFL_CRON: "* * * * *" })).toBe("invalid");
    expect(scheduledRoute("*/5 * * * *", { SPORTS_NFL_CRON: "*/5 * * * *", SPORTS_NBA_CRON: "*/5 * * * *" })).toBe("invalid");
    expect(scheduledRoute("42 * * * *", {})).toBe("unrecognized");
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await bindings.DB.prepare("INSERT INTO staff_login_attempts(id,source_hash,created_at) VALUES('old','fixture',0)").run();
    await tick("* * * * *", Date.now());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await bindings.DB.prepare("SELECT id FROM staff_login_attempts WHERE id='old'").first()).toBeNull();
  });

  it("deduplicates concurrent delivery and fences expired owners", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(SAMPLE_NFL_SEED_PAYLOAD), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const now = Date.now();
    const results = await Promise.all([runLeagueIngestion("NFL", "*/5 * * * *", now, config()), runLeagueIngestion("NFL", "*/5 * * * *", now, config())]);
    expect(results.map(result => result.status).sort()).toEqual(["duplicate-or-busy", "success"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await bindings.DB.prepare("UPDATE sports_ingestion_state SET lease_owner='new-owner',lease_expires_at=? WHERE league='NFL'").bind(new Date(Date.now() + 60_000).toISOString()).run();
    const oldWriter = new SportsDataWriteRepository(bindings.DB, { league: "NFL", owner: "expired-owner" });
    await expect(new NflDataProvider(oldWriter).ingest({ ...SAMPLE_NFL_SEED_PAYLOAD, games: [{ ...SAMPLE_NFL_SEED_PAYLOAD.games[0], externalId: "fenced" }] }, "nfl-fixture")).rejects.toThrow();
    expect(await bindings.DB.prepare("SELECT id FROM sports_games WHERE id='nfl_fenced'").first()).toBeNull();
    await bindings.DB.prepare("UPDATE sports_ingestion_state SET lease_expires_at='2000-01-01T00:00:00.000Z' WHERE league='NFL'").run();
    expect((await runLeagueIngestion("NFL", "*/5 * * * *", now + 1, config())).status).toBe("success");
  });

  it("retries transient failures per league and records failures without feed secrets", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      calls++;
      return calls < 3 ? new Response("unavailable", { status: 503, headers: { "Retry-After": "0" } }) : new Response(JSON.stringify(SAMPLE_NFL_SEED_PAYLOAD), { status: 200 });
    }));
    const now = Date.now();
    expect((await runLeagueIngestion("NFL", "*/5 * * * *", now, config())).status).toBe("success");
    expect(calls).toBe(3);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("denied", { status: 401 })));
    const bad = { ...config(), NBA_FEED_URL: "https://feed.test/nba?token=secret" };
    expect((await runLeagueIngestion("NBA", "1-59/5 * * * *", now, bad)).status).toBe("failed");
    const state = await bindings.DB.prepare("SELECT last_status,last_error,last_success_at FROM sports_ingestion_state WHERE league='NBA'").first();
    expect(state).toMatchObject({ last_status: "failed", last_error: "INGESTION_FAILED", last_success_at: null });
    expect(JSON.stringify(state)).not.toContain("secret");
    expect(receiptFreshness(new Date(now - 10_000).toISOString(), "20", now)).toBe("within-target");
    expect(receiptFreshness(new Date(now - 30_000).toISOString(), "20", now)).toBe("late");
    expect(receiptFreshness(new Date(now).toISOString(), undefined, now)).toBe("unknown");
  });
});
