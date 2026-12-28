import { afterEach, describe, expect, it, vi } from "vitest";
import { runScheduledSportsJob, type ScheduledSportsEnv } from "../../../apps/worker/src/scheduled.js";
import { SportsAccuracyService } from "../../../services/sports-accuracy/service.js";
import { SportsDataWriteRepository } from "../../../services/sports-data/repository.js";
import { SAMPLE_NBA_SEED_PAYLOAD, SAMPLE_NFL_SEED_PAYLOAD } from "../../../services/sports-data/seed.js";

function createScheduledD1Mock(unsettledGameIds: string[]) {
  const db = {
    prepare(sql: string) {
      const statement = {
        bind() { return statement; },
        async all<T>(): Promise<{ results: T[] }> {
          if (sql.includes("FROM sports_games g") && sql.includes("a.id IS NULL")) {
            return { results: unsettledGameIds.map((id) => ({ id })) as T[] };
          }
          return { results: [] };
        },
      };
      return statement;
    },
  };
  return db as unknown as D1Database;
}

const gradedRecord = (gameId: string) => ({
  id: `acc_${gameId}_v1`, predictionId: `pred_${gameId}`, predictionVersionId: `pred_${gameId}_v1`,
  gameId, homeTeamId: "home_team", awayTeamId: "away_team", modelVersion: "max-predict-v1.0",
  predictedHomeWinProb: 0.62, predictedSpread: -3.5, predictedTotal: 49.5, confidence: 0.8,
  actualHomeScore: 27, actualAwayScore: 24, winCorrect: true, spreadError: 0.5,
  spreadAccurate: true, totalError: 1.5, totalAccurate: true, brierScore: 0.1444,
  settledAt: "2026-12-08T21:00:00Z",
});

describe("Scheduled sports cron job", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("ingests configured NFL and NBA feeds and settles final games", async () => {
    const upsert = vi.spyOn(SportsDataWriteRepository.prototype, "upsert").mockResolvedValue({
      teamsUpserted: 2, gamesUpserted: 2, playersUpserted: 2, standingsUpserted: 2, injuriesUpserted: 1,
    });
    const settle = vi.spyOn(SportsAccuracyService.prototype, "settleGame").mockImplementation(async (id) => [gradedRecord(id)]);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.includes("nfl") ? SAMPLE_NFL_SEED_PAYLOAD : SAMPLE_NBA_SEED_PAYLOAD;
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await runScheduledSportsJob("0 * * * *", {
      DB: createScheduledD1Mock(["nfl_game", "nba_game"]),
      NFL_FEED_URL: "https://feeds.example.test/nfl.json",
      NBA_FEED_URL: "https://feeds.example.test/nba.json",
      NFL_FEED_SOURCE_ID: "test-nfl-source",
      NBA_FEED_SOURCE_ID: "test-nba-source",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(upsert.mock.calls[0][0].games[0]).toMatchObject({ sourceId: "test-nfl-source", sourceEventId: SAMPLE_NFL_SEED_PAYLOAD.games[0].externalId });
    expect(upsert.mock.calls[1][0].games[0]).toMatchObject({ sourceId: "test-nba-source", sourceEventId: SAMPLE_NBA_SEED_PAYLOAD.games[0].gameId });
    expect(result.ingestedLeagues).toEqual(["NFL", "NBA"]);
    expect(settle).toHaveBeenNthCalledWith(1, "nfl_game");
    expect(settle).toHaveBeenNthCalledWith(2, "nba_game");
    expect(result).toMatchObject({ settledGames: 2, settledRecords: 2, errors: [] });
  });

  it("does not expose feed URLs when a request fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Unauthorized", { status: 401 })));
    const result = await runScheduledSportsJob("test", { DB: createScheduledD1Mock([]), NFL_FEED_URL: "https://feeds.example.test/?secret=private" });
    expect(result.errors).toEqual(["NFL sync failed: Feed request failed (401)"]);
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it("isolates feed and per-game settlement failures", async () => {
    vi.spyOn(SportsDataWriteRepository.prototype, "upsert").mockResolvedValue({
      teamsUpserted: 2, gamesUpserted: 2, playersUpserted: 2, standingsUpserted: 2, injuriesUpserted: 1,
    });
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("nfl")) return new Response("Upstream error", { status: 502 });
      return new Response(JSON.stringify(SAMPLE_NBA_SEED_PAYLOAD), { status: 200 });
    }));
    const settle = vi.spyOn(SportsAccuracyService.prototype, "settleGame").mockImplementation(async (id) => {
      if (id === "bad_game") throw new Error("Missing final scores");
      return [];
    });

    const result = await runScheduledSportsJob("*/30 * * * *", {
      DB: createScheduledD1Mock(["bad_game", "good_game"]),
      NFL_FEED_URL: "https://feeds.example.test/nfl.json",
      NBA_FEED_URL: "https://feeds.example.test/nba.json",
    });

    expect(result.ingestedLeagues).toEqual(["NBA"]);
    expect(settle).toHaveBeenCalledTimes(2);
    expect(result.settledGames).toBe(1);
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0]).toContain("502");
    expect(result.errors[1]).toContain("Settle bad_game failed");
  });
});
