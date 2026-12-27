import { applyD1Migrations, env, type D1Migration } from "cloudflare:test";
import { beforeAll, expect, it } from "vitest";
import marketplace from "../../apps/worker/src/marketplace-worker";
import { stagingRead } from "../../tools/beemax-wp009/sports-reader";

const { DB, OTHER_DB, TEST_MIGRATIONS } = env as unknown as {
  DB: D1Database; OTHER_DB: D1Database; TEST_MIGRATIONS: D1Migration[];
};
const origin = "https://staging.example.invalid";
const path = "/api/sports/mission-control";
const url = "https://sports.internal" + path;
const grant = crypto.randomUUID();
const bindings = { ENVIRONMENT: "staging", SPORTS_STAGING_DB: OTHER_DB, SPORTS_READ_GRANT: grant };

beforeAll(async () => {
  await applyD1Migrations(OTHER_DB, TEST_MIGRATIONS);
  await OTHER_DB.prepare("INSERT INTO sports_teams(id,league_id,name,city,abbreviation) VALUES('canary','local','Fixture','Lab','FIX')").run();
});

it("reads catalog and v2 telemetry from dedicated staging D1 but exposes only health through Marketplace", async () => {
  const count = async () => (await OTHER_DB.prepare("SELECT count(*) AS n FROM sports_teams").first<number>("n"));
  const before = await count();
  expect(before).toBeGreaterThan(0);
  expect(await DB.prepare("SELECT name FROM sqlite_master WHERE name='sports_teams'").first()).toBeNull();
  let upstreamPayload: unknown;
  const fetchSports = async (req: Request) => {
    const upstream = await stagingRead(req, bindings);
    upstreamPayload = await upstream.clone().json();
    return upstream;
  };
  const response = await marketplace.fetch(new Request(origin + path, { headers: { Origin: origin } }), {
    DB, ENVIRONMENT: "staging", ALLOWED_ORIGINS: origin, SPORTS_TELEMETRY_TOKEN: grant,
    SPORTS_API: { fetch: fetchSports } as unknown as Fetcher,
  });
  expect(response.status).toBe(200);
  expect(upstreamPayload).toMatchObject({
    systemHealth: "healthy", catalog: { teams: before }, v2Telemetry: { leaderboard: [] },
  });
  expect(await response.json()).toEqual({ systemHealth: "healthy" });
  expect(await count()).toBe(before);
});

it("refuses missing and mismatched grants and methods outside the read contract", async () => {
  const headers = { Authorization: "Bearer " + grant };
  expect((await stagingRead(new Request(url), bindings)).status).toBe(403);
  expect((await stagingRead(new Request(url, { headers }), { ...bindings, SPORTS_READ_GRANT: crypto.randomUUID() })).status).toBe(403);
  expect((await stagingRead(new Request(url, { headers, method: "POST" }), bindings)).status).toBe(405);
  for (const other of [url + "?alternate=1", "https://sports.internal/api/sports/games"]) {
    expect((await stagingRead(new Request(other, { headers }), bindings)).status).toBe(404);
  }
});

it("refuses an undeclared, wrong or unavailable environment without fallback", async () => {
  const request = new Request(url, { headers: { Authorization: "Bearer " + grant } });
  for (const override of [
    { SPORTS_READ_GRANT: "" }, { ENVIRONMENT: "production" },
    { SPORTS_STAGING_DB: undefined }, { SPORTS_STAGING_DB: DB },
  ]) {
    expect((await stagingRead(request, { ...bindings, ...override })).status).toBe(503);
  }
});
