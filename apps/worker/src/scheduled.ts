import { SportsAccuracyService } from "../../../services/sports-accuracy/service.js";
import { MlbDataProvider, type RawMlbFeed } from "../../../services/sports-data/providers/mlb.js";
import { NbaDataProvider } from "../../../services/sports-data/providers/nba.js";
import { NhlDataProvider, type RawNhlFeed } from "../../../services/sports-data/providers/nhl.js";
import { NflDataProvider } from "../../../services/sports-data/providers/nfl.js";
import { SportsDataWriteRepository } from "../../../services/sports-data/repository.js";
import type { RawNbaPayload, RawNflPayload } from "../../../services/sports-data/types.js";

export interface ScheduledSportsEnv {
  DB: D1Database;
  NFL_FEED_URL?: string;
  NBA_FEED_URL?: string;
  MLB_FEED_URL?: string;
  NHL_FEED_URL?: string;
}

export interface LeagueIngestionTelemetry {
  league: "NFL" | "NBA" | "MLB" | "NHL";
  gameCount: number;
  attempts: number;
  rateLimitedCount: number;
}

export interface ScheduledSportsSummary {
  cron: string;
  ingestedLeagues: Array<"NFL" | "NBA" | "MLB" | "NHL">;
  ingestionTelemetry: LeagueIngestionTelemetry[];
  settledGames: number;
  settledRecords: number;
  errors: string[];
}

const MAX_FEED_ATTEMPTS = 4;
const MAX_RETRY_AFTER_MS = 15_000;

function retryDelay(response: Response | undefined, attempt: number): number {
  const retryAfter = response?.headers.get("Retry-After");
  if (retryAfter) {
    const seconds = Number(retryAfter.trim());
    const retryAt = Number.isFinite(seconds) ? seconds * 1_000 : Date.parse(retryAfter);
    if (Number.isFinite(retryAt)) {
      const delay = Number.isFinite(seconds) ? retryAt : retryAt - Date.now();
      return Math.min(MAX_RETRY_AFTER_MS, Math.max(0, delay));
    }
  }
  return Math.min(4_000, 250 * 2 ** attempt) * (0.75 + Math.random() * 0.5);
}

async function fetchFeed(url: string): Promise<{ data: unknown; attempts: number; rateLimitedCount: number }> {
  let rateLimitedCount = 0;
  for (let attempt = 0; attempt < MAX_FEED_ATTEMPTS; attempt += 1) {
    let response: Response | undefined;
    try {
      response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "MAX-SPORTS/2.0 Cloudflare Worker" },
        signal: AbortSignal.timeout(8_000),
      });
      if (response.ok) return { data: await response.json(), attempts: attempt + 1, rateLimitedCount };
      if (response.status === 429) rateLimitedCount += 1;
      const retryable = [408, 429, 500, 502, 503, 504].includes(response.status);
      if (!retryable || attempt === MAX_FEED_ATTEMPTS - 1) {
        throw new Error(`Feed request failed (${response.status}) for ${url}`);
      }
    } catch (error) {
      if (attempt === MAX_FEED_ATTEMPTS - 1) {
        throw error instanceof Error ? error : new Error(`Feed request failed for ${url}`);
      }
      if (response && ![408, 429, 500, 502, 503, 504].includes(response.status)) throw error;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, retryDelay(response, attempt)));
  }
  throw new Error(`Feed retries exhausted for ${url}`);
}

type SportsFeedPayload = Record<string, unknown> & { games: unknown[] };

function validateFeedShape(league: string, value: unknown, requiredArrays: string[]): asserts value is SportsFeedPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${league} feed payload must be a JSON object`);
  const payload = value as Record<string, unknown>;
  if (!Array.isArray(payload.teams) || !Array.isArray(payload.games)) throw new Error(`${league} feed payload must include teams and games arrays`);
  for (const key of requiredArrays) {
    if (!Array.isArray(payload[key])) throw new Error(`${league} feed payload must include a ${key} array`);
  }
  if (typeof payload.season !== "string" && typeof payload.season !== "number") throw new Error(`${league} feed payload must include a season`);
}

export async function runScheduledSportsJob(cron: string, env: ScheduledSportsEnv): Promise<ScheduledSportsSummary> {
  const summary: ScheduledSportsSummary = {
    cron,
    ingestedLeagues: [],
    ingestionTelemetry: [],
    settledGames: 0,
    settledRecords: 0,
    errors: [],
  };
  const writer = new SportsDataWriteRepository(env.DB);
  const accuracy = new SportsAccuracyService(env.DB);

  const feeds: Array<{
    league: LeagueIngestionTelemetry["league"];
    url?: string;
    requiredArrays: string[];
    ingest: (payload: SportsFeedPayload) => Promise<number>;
  }> = [
    { league: "NFL", url: env.NFL_FEED_URL, requiredArrays: ["players", "standings", "injuries"], ingest: async (p) => { await new NflDataProvider(writer).ingest(p as unknown as RawNflPayload); return p.games.length; } },
    { league: "NBA", url: env.NBA_FEED_URL, requiredArrays: ["players", "standings", "injuries"], ingest: async (p) => { await new NbaDataProvider(writer).ingest(p as unknown as RawNbaPayload); return p.games.length; } },
    { league: "MLB", url: env.MLB_FEED_URL, requiredArrays: [], ingest: async (p) => { const result = await new MlbDataProvider(writer).ingest(p as unknown as RawMlbFeed); return result.games.length; } },
    { league: "NHL", url: env.NHL_FEED_URL, requiredArrays: [], ingest: async (p) => { const result = await new NhlDataProvider(writer).ingest(p as unknown as RawNhlFeed); return result.games.length; } },
  ];

  for (const feed of feeds) {
    if (!feed.url) continue;
    try {
      const fetched = await fetchFeed(feed.url);
      validateFeedShape(feed.league, fetched.data, feed.requiredArrays);
      const gameCount = await feed.ingest(fetched.data);
      summary.ingestedLeagues.push(feed.league);
      summary.ingestionTelemetry.push({ league: feed.league, gameCount, attempts: fetched.attempts, rateLimitedCount: fetched.rateLimitedCount });
    } catch (error) {
      summary.errors.push(error instanceof Error ? `${feed.league} sync failed: ${error.message}` : `${feed.league} sync failed`);
    }
  }

  try {
    const pending = await env.DB.prepare(
      `SELECT DISTINCT g.id
       FROM sports_games g
       INNER JOIN sports_predictions p ON p.game_id = g.id
       INNER JOIN sports_prediction_versions pv ON pv.prediction_id = p.id
       LEFT JOIN sports_accuracy a ON a.prediction_version_id = pv.id
       WHERE g.status = 'final' AND g.home_score IS NOT NULL AND g.away_score IS NOT NULL AND a.id IS NULL AND julianday(pv.created_at) < julianday(g.game_date)`,
    ).all<{ id: string }>();
    for (const { id } of pending.results) {
      try {
        const records = await accuracy.settleGame(id);
        summary.settledGames += 1;
        summary.settledRecords += records.length;
      } catch (error) {
        summary.errors.push(error instanceof Error ? `Settle ${id} failed: ${error.message}` : `Settle ${id} failed`);
      }
    }
  } catch (error) {
    summary.errors.push(error instanceof Error ? `Settlement query failed: ${error.message}` : "Settlement query failed");
  }

  return summary;
}
