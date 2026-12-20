import { afterEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../../../apps/worker/src/types.js";
import { withMissionControlV2Telemetry } from "../../../apps/worker/src/routes/sports-v2-telemetry.js";

const endpoint = "https://fixture.invalid/api/sports/mission-control";
const base = { systemHealth: "healthy", catalog: { games: 4 }, accuracy: { sampleSize: 0 } };
const response = () => Response.json(base, { headers: { "Cache-Control": "no-store", ETag: '"base"' } });
const clvColumns = ["spread_clv", "total_clv", "prob_clv"].map((name) => ({ name }));
const reading = (brier: number) => Array.from({ length: 20 }, (_, index) => ({
  game_id: String(index), model_version: "fixture", predicted_home_win_prob: 0.95,
  actual_home_score: 3, actual_away_score: 1, win_correct: 1, brier_score: brier,
  settled_at: "2099-01-01T00:00:00Z",
}));

function fixture(query: (sql: string) => unknown[] | Promise<unknown[]>) {
  const read = vi.fn(query);
  const env = { DB: { prepare: (sql: string) => ({ all: async () => ({ results: await read(sql) }) }) } } as unknown as Env;
  return { env, read };
}

function run(env: Env, input = response(), request = new Request(endpoint)) {
  return withMissionControlV2Telemetry(request, input, env);
}

async function expectDegraded(result: Response) {
  expect(result.status).toBe(200);
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(result.headers.has("ETag")).toBe(false);
  expect(await result.json()).toEqual({ ...base, systemHealth: "degraded" });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Mission Control telemetry fault matrix", () => {
  it("D01 degrades on read failure and on a telemetry deadline", async () => {
    const failed = fixture(() => { throw new Error("mock D1 unavailable"); });
    await expectDegraded(await run(failed.env));
    const stalled = fixture(() => new Promise<never>(() => {}));
    // A stalled read exercises the real deadline instead of throwing a synthetic timeout.
    await expectDegraded(await run(stalled.env));
    expect(stalled.read).toHaveBeenCalled();
  });

  it("D02 computes telemetry even when schema inspection fails", async () => {
    const { env, read } = fixture(sql => {
      if (sql.startsWith("PRAGMA")) throw new Error("mock PRAGMA unsupported");
      if (sql.includes("sqlite_master")) return [];
      return reading(0.01);
    });
    const result = await (await run(env)).json();
    expect(result.v2Telemetry.leaderboard[0].settledCount).toBe(20);
    expect(result.systemHealth).toBe("healthy");
    expect(read.mock.calls.some(([sql]) => sql.includes("spread_clv"))).toBe(true);
  });

  it("D03 retains partial telemetry and null CLV on legacy schema", async () => {
    const { env } = fixture(sql => {
      if (sql.startsWith("PRAGMA")) return clvColumns;
      if (sql.includes("sqlite_master")) return [];
      if (sql.includes("spread_clv")) throw new Error("no such column: spread_clv");
      return reading(0.01);
    });
    const result = await (await run(env)).json();
    expect(result.v2Telemetry.leaderboard[0]).toMatchObject({ settledCount: 20, avgSpreadClv: null });
    expect(result.systemHealth).toBe("healthy");
  });

  it.each([
    ["D04", "mock CLV storage error"],
    ["D05", "no such column: spread_clv"],
  ])("%s degrades when telemetry cannot produce a compatible result", async (id, error) => {
    const { env, read } = fixture(sql => {
      if (sql.startsWith("PRAGMA")) return clvColumns;
      if (sql.includes("sqlite_master")) return [];
      if (sql.includes("spread_clv")) throw new Error(error);
      throw new Error("mock legacy read unavailable");
    });
    await expectDegraded(await run(env));
    expect(read.mock.calls.some(([sql]) => sql.includes("FROM sports_accuracy") && !sql.includes("spread_clv"))).toBe(id === "D05");
  });

  it("D06 rejects a malformed successful base without fetching enrichment", async () => {
    const { env, read } = fixture(() => []);
    for (const malformed of [new Response("broken JSON"), Response.json(null), Response.json([])]) {
      const result = await run(env, malformed);
      expect(result.status).toBe(500);
      expect(await result.json()).toEqual({ error: "Portal data is unavailable" });
    }
    expect(read).not.toHaveBeenCalled();
  });

  it("D07 preserves non-target responses and existing auth denials", async () => {
    const { env, read } = fixture(() => []);
    const original = response();
    expect(await run(env, original, new Request(endpoint, { method: "POST" }))).toBe(original);
    expect(await run(env, original, new Request(endpoint + "/other"))).toBe(original);
    for (const status of [401, 403, 500]) {
      const denied = Response.json({ error: "fixture upstream response" }, { status });
      expect(await run(env, denied)).toBe(denied);
    }
    expect(read).not.toHaveBeenCalled();
  });

  it("D08 distinguishes empty results from an invalid telemetry payload", async () => {
    const empty = fixture(() => []);
    const result = await (await run(empty.env)).json();
    expect(result.v2Telemetry.leaderboard).toEqual([]);
    expect(result.activeDriftAlerts).toBe(0);

    const invalid = fixture(sql => sql.includes("FROM sports_accuracy") ? undefined as unknown as unknown[] : []);
    await expectDegraded(await run(invalid.env));
  });

  it("D09 remains degraded on repeated failure, then recovers", async () => {
    let failing = true;
    const { env } = fixture(() => {
      if (failing) throw new Error("mock D1 unavailable");
      return [];
    });
    await expectDegraded(await run(env));
    await expectDegraded(await run(env));
    failing = false;
    expect(await (await run(env)).json()).toMatchObject({ ...base, v2Telemetry: { systemHealth: "healthy" } });
  });

  it("D10 uses computed health and preserves non-body headers and base counts", async () => {
    for (const [brier, expected] of [[0.01, "healthy"], [0.24, "degraded"], [0.3, "critical"]] as const) {
      const { env } = fixture(sql => sql.includes("FROM sports_accuracy") ? reading(brier) : []);
      const result = await run(env);
      expect(result.status).toBe(200);
      expect(result.headers.get("Cache-Control")).toBe("no-store");
      expect(await result.json()).toMatchObject({ catalog: base.catalog, systemHealth: expected, v2Telemetry: { systemHealth: expected } });
    }
  });
});
