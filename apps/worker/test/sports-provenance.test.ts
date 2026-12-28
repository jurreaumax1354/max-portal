import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/types";
import { NflDataProvider } from "../../../services/sports-data/providers/nfl";
import { NbaDataProvider } from "../../../services/sports-data/providers/nba";
import { SportsDataWriteRepository } from "../../../services/sports-data/repository";
import { SAMPLE_NBA_SEED_PAYLOAD, SAMPLE_NFL_SEED_PAYLOAD } from "../../../services/sports-data/seed";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });

async function get(path: string) {
  const ctx = createExecutionContext();
  const result = await worker.fetch(new Request(`https://portal.test${path}`, { headers: { Authorization: "Bearer synthetic-test-token" } }), bindings, ctx);
  await waitOnExecutionContext(ctx);
  expect(result.status).toBe(200);
  return result.json();
}

describe("sports catalog provenance", () => {
  it("persists source and receipt times, exposes them through the API, and rejects older source updates", async () => {
    const writer = new SportsDataWriteRepository(bindings.DB);
    const nfl = new NflDataProvider(writer);
    const game = { ...SAMPLE_NFL_SEED_PAYLOAD.games[0], externalId: "provenance", sourceUpdatedAt: "2026-12-20T12:00:00Z", homePoints: 10 };
    const feed = { ...SAMPLE_NFL_SEED_PAYLOAD, games: [game] };
    await nfl.ingest(feed, "test-nfl-source");
    const initial = await bindings.DB.prepare("SELECT source_id,source_event_id,source_updated_at,ingested_at,last_ingested_at,home_score FROM sports_games WHERE id=?").bind("nfl_provenance").first<Record<string, string | number>>();
    expect(initial).toMatchObject({ source_id: "test-nfl-source", source_event_id: "provenance", source_updated_at: "2026-12-20T12:00:00.000Z", home_score: 10 });
    expect(Date.parse(initial!.ingested_at as string)).not.toBeNaN();
    expect(initial!.last_ingested_at).toBe(initial!.ingested_at);
    const replay = await nfl.ingest({ ...feed, games: [{ ...game, sourceUpdatedAt: "2026-12-19T12:00:00Z", homePoints: 1 }] }, "test-nfl-source");
    expect(replay.gamesUpserted).toBe(0);
    const unchanged = await bindings.DB.prepare("SELECT home_score,ingested_at,last_ingested_at FROM sports_games WHERE id=?").bind("nfl_provenance").first();
    expect(unchanged).toMatchObject({ home_score: 10, ingested_at: initial!.ingested_at, last_ingested_at: initial!.last_ingested_at });
    const conflict = await nfl.ingest({ ...feed, games: [{ ...game, homePoints: 99 }] }, "another-source");
    expect(conflict.gamesUpserted).toBe(0);
    const withoutTimestamp = await nfl.ingest({ ...feed, games: [{ ...game, sourceUpdatedAt: undefined, homePoints: 99 }] }, "test-nfl-source");
    expect(withoutTimestamp.gamesUpserted).toBe(0);
    await nfl.ingest({ ...feed, games: [{ ...game, sourceUpdatedAt: "2026-12-21T12:00:00Z", homePoints: 14 }] }, "test-nfl-source");
    const updated = await get("/api/sports/games/nfl_provenance") as Record<string, unknown>;
    expect(updated).toMatchObject({ sourceId: "test-nfl-source", sourceEventId: "provenance", sourceUpdatedAt: "2026-12-21T12:00:00.000Z", ingestedAt: initial!.ingested_at, homeScore: 14 });
    expect(Date.parse(updated.lastIngestedAt as string)).not.toBeNaN();

    await new NbaDataProvider(writer).ingest({ ...SAMPLE_NBA_SEED_PAYLOAD, games: [{ ...SAMPLE_NBA_SEED_PAYLOAD.games[0], gameId: "provenance" }] }, "synthetic-fixture");
    const nba = await get("/api/sports/games/nba_provenance") as Record<string, unknown>;
    expect(nba).toMatchObject({ sourceId: "synthetic-fixture", sourceEventId: "provenance", sourceUpdatedAt: null });
    const freshness = await get("/api/sports/catalog-freshness") as { leagues: Array<Record<string, unknown>> };
    expect(freshness.leagues).toEqual(expect.arrayContaining([
      expect.objectContaining({ leagueId: "league_nfl", games: 1, unknownSource: 0, unknownSourceUpdate: 0, unknownReceipt: 0 }),
      expect.objectContaining({ leagueId: "league_nba", games: 1, unknownSource: 0, unknownSourceUpdate: 1, unknownReceipt: 0 }),
    ]));
  });

  it("leaves pre-migration-style records unknown and rejects malformed source timestamps", async () => {
    await bindings.DB.prepare("INSERT OR IGNORE INTO sports_teams(id,league_id,name,city,abbreviation) VALUES(?,?,?,?,?)").bind("nfl_team_kc", "league_nfl", "Chiefs", "Kansas City", "KC").run();
    await bindings.DB.prepare("INSERT OR IGNORE INTO sports_teams(id,league_id,name,city,abbreviation) VALUES(?,?,?,?,?)").bind("nfl_team_buf", "league_nfl", "Bills", "Buffalo", "BUF").run();
    await bindings.DB.prepare(`INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season,status) VALUES(?,?,?,?,?,?,?)`).bind("nfl_legacy", "league_nfl", "nfl_team_kc", "nfl_team_buf", "2026-01-01T00:00:00Z", 2026, "scheduled").run();
    const legacy = await get("/api/sports/games/nfl_legacy") as Record<string, unknown>;
    expect(legacy).toMatchObject({ sourceId: null, sourceEventId: null, sourceUpdatedAt: null, ingestedAt: null, lastIngestedAt: null });
    const provider = new NflDataProvider(new SportsDataWriteRepository(bindings.DB));
    const collision = await provider.ingest({ ...SAMPLE_NFL_SEED_PAYLOAD, games: [{ ...SAMPLE_NFL_SEED_PAYLOAD.games[0], externalId: "legacy" }] }, "test-nfl-source");
    expect(collision.gamesUpserted).toBe(0);
    await expect(provider.ingest({ ...SAMPLE_NFL_SEED_PAYLOAD, games: [{ ...SAMPLE_NFL_SEED_PAYLOAD.games[0], sourceUpdatedAt: "yesterday" }] }, "test-nfl-source")).rejects.toThrow("Invalid sports source update timestamp");
    await expect(provider.ingest({ ...SAMPLE_NFL_SEED_PAYLOAD, games: [{ ...SAMPLE_NFL_SEED_PAYLOAD.games[0], sourceUpdatedAt: "2026-02-30T00:00:00Z" }] }, "test-nfl-source")).rejects.toThrow("Invalid sports source update timestamp");
    await expect(provider.ingest({ ...SAMPLE_NFL_SEED_PAYLOAD, games: [SAMPLE_NFL_SEED_PAYLOAD.games[0], SAMPLE_NFL_SEED_PAYLOAD.games[0]] }, "test-nfl-source")).rejects.toThrow("Duplicate NFL event ID");
  });
});
