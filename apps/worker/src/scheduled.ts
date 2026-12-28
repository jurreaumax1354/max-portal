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
  NFL_FEED_SOURCE_ID?: string;
  NBA_FEED_SOURCE_ID?: string;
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

type ScheduledOptions = {
  leagues?: LeagueIngestionTelemetry["league"][];
  settle?: boolean;
  fence?: { league: "NFL" | "NBA"; owner: string };
};

const MAX_FEED_ATTEMPTS = 4;
const MAX_RETRY_AFTER_MS = 15_000;

export class FeedError extends Error {
  constructor(message: string, readonly category: "temporary" | "rejected" | "invalid", readonly status?: number) { super(message); }
}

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

async function boundedJson(response: Response, limit: number): Promise<unknown> {
  const declared = response.headers.get("Content-Length");
  if (declared && Number(declared) > limit) throw new Error("Feed response too large");
  if (!response.body) throw new Error("Feed response missing");
  const reader = response.body.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > limit) { await reader.cancel(); throw new Error("Feed response too large"); }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

export async function fetchFeed(url: string, additionalHeaders: Record<string, string> = {}, maxBytes?: number): Promise<{ data: unknown; attempts: number; rateLimitedCount: number; quotaRemaining: number | null; quotaCost: number | null }> {
  let rateLimitedCount = 0;
  for (let attempt = 0; attempt < MAX_FEED_ATTEMPTS; attempt += 1) {
    let response: Response | undefined;
    try {
      response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "MAX-SPORTS/2.0 Cloudflare Worker", ...additionalHeaders },
        signal: AbortSignal.timeout(8_000),
      });
      if (response.ok) {
        const quota = (name: string) => {
          const raw = response!.headers.get(name);
          return raw && /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : null;
        };
        return { data: maxBytes === undefined ? await response.json() : await boundedJson(response, maxBytes), attempts: attempt + 1, rateLimitedCount, quotaRemaining: quota("x-requests-remaining"), quotaCost: quota("x-requests-last") };
      }
      if (response.status === 429) rateLimitedCount += 1;
      const retryable = [408, 429, 500, 502, 503, 504].includes(response.status);
      if (!retryable || attempt === MAX_FEED_ATTEMPTS - 1) {
        throw new FeedError(`Feed request failed (${response.status})`, retryable ? "temporary" : "rejected", response.status);
      }
    } catch (error) {
      if (error instanceof FeedError) throw error;
      if (attempt === MAX_FEED_ATTEMPTS - 1) {
        throw new FeedError(response?.ok ? "Invalid feed response" : response ? `Feed request failed (${response.status})` : "Feed request failed", response?.ok ? "invalid" : "temporary", response?.status);
      }
      if (response && ![408, 429, 500, 502, 503, 504].includes(response.status)) throw new FeedError(response.ok ? "Invalid feed response" : `Feed request failed (${response.status})`, response.ok ? "invalid" : "rejected", response.status);
    }
    await new Promise<void>((resolve) => setTimeout(resolve, retryDelay(response, attempt)));
  }
  throw new FeedError("Feed retries exhausted", "temporary");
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

export async function runScheduledSportsJob(cron: string, env: ScheduledSportsEnv, options: ScheduledOptions = {}): Promise<ScheduledSportsSummary> {
  const summary: ScheduledSportsSummary = {
    cron,
    ingestedLeagues: [],
    ingestionTelemetry: [],
    settledGames: 0,
    settledRecords: 0,
    errors: [],
  };
  const writer = new SportsDataWriteRepository(env.DB, options.fence);
  const accuracy = new SportsAccuracyService(env.DB);

  const feeds: Array<{
    league: LeagueIngestionTelemetry["league"];
    url?: string;
    requiredArrays: string[];
    ingest: (payload: SportsFeedPayload) => Promise<number>;
  }> = [
    { league: "NFL", url: env.NFL_FEED_URL, requiredArrays: ["players", "standings", "injuries"], ingest: async (p) => (await new NflDataProvider(writer).ingest(p as unknown as RawNflPayload, env.NFL_FEED_SOURCE_ID)).gamesUpserted },
    { league: "NBA", url: env.NBA_FEED_URL, requiredArrays: ["players", "standings", "injuries"], ingest: async (p) => (await new NbaDataProvider(writer).ingest(p as unknown as RawNbaPayload, env.NBA_FEED_SOURCE_ID)).gamesUpserted },
    { league: "MLB", url: env.MLB_FEED_URL, requiredArrays: [], ingest: async (p) => { const result = await new MlbDataProvider(writer).ingest(p as unknown as RawMlbFeed); return result.games.length; } },
    { league: "NHL", url: env.NHL_FEED_URL, requiredArrays: [], ingest: async (p) => { const result = await new NhlDataProvider(writer).ingest(p as unknown as RawNhlFeed); return result.games.length; } },
  ];

  for (const feed of feeds) {
    if (options.leagues && !options.leagues.includes(feed.league)) continue;
    if (!feed.url) continue;
    try {
      const fetched = await fetchFeed(feed.url);
      validateFeedShape(feed.league, fetched.data, feed.requiredArrays);
      const gameCount = await feed.ingest(fetched.data);
      summary.ingestedLeagues.push(feed.league);
      summary.ingestionTelemetry.push({ league: feed.league, gameCount, attempts: fetched.attempts, rateLimitedCount: fetched.rateLimitedCount });
      if ((feed.league === "NFL" || feed.league === "NBA") && gameCount < fetched.data.games.length) summary.errors.push(`${feed.league} sync skipped ${fetched.data.games.length - gameCount} older or conflicting game update(s)`);
    } catch (error) {
      summary.errors.push(error instanceof Error ? `${feed.league} sync failed: ${error.message}` : `${feed.league} sync failed`);
    }
  }

  if (options.settle !== false) try {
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
