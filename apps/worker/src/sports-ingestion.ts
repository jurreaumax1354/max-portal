import { sourceIdentity } from "../../../services/sports-data/provenance.js";
import { runScheduledSportsJob } from "./scheduled.js";
import type { Env } from "./types.js";

export type SportsLeague = "NFL" | "NBA";
export type ScheduledRoute = SportsLeague | "portal" | "invalid" | "unrecognized";
const LEASE_MS = 180_000;

/** Unrecognized schedules never fall through to unrelated Portal jobs. */
export function scheduledRoute(cron: string, env: Pick<Env, "SPORTS_NFL_CRON" | "SPORTS_NBA_CRON" | "PORTAL_SCHEDULE_CRON">): ScheduledRoute {
  const portal = env.PORTAL_SCHEDULE_CRON || "* * * * *";
  const nfl = env.SPORTS_NFL_CRON;
  const nba = env.SPORTS_NBA_CRON;
  const matches = [cron === portal ? "portal" : null, nfl && cron === nfl ? "NFL" : null, nba && cron === nba ? "NBA" : null].filter(Boolean);
  if (matches.length > 1) return "invalid";
  return (matches[0] as ScheduledRoute | undefined) ?? "unrecognized";
}

/** At most one active owner per league; the scheduled timestamp also rejects duplicate deliveries. */
export async function runLeagueIngestion(league: SportsLeague, cron: string, scheduledAt: number, env: Env) {
  if (!Number.isSafeInteger(scheduledAt) || scheduledAt <= 0) throw new Error("Invalid scheduled time");
  const owner = crypto.randomUUID();
  const now = Date.now();
  const acquired = await env.DB.prepare(`INSERT INTO sports_ingestion_state(league,scheduled_at,lease_owner,lease_expires_at,last_attempt_at,last_status,last_error)
    VALUES(?,?,?,?,?,'running',NULL) ON CONFLICT(league) DO UPDATE SET
    scheduled_at=excluded.scheduled_at,lease_owner=excluded.lease_owner,lease_expires_at=excluded.lease_expires_at,
    last_attempt_at=excluded.last_attempt_at,last_status='running',last_error=NULL
    WHERE (sports_ingestion_state.lease_owner IS NULL OR sports_ingestion_state.lease_expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      AND excluded.scheduled_at>sports_ingestion_state.scheduled_at`).bind(league, scheduledAt, owner, new Date(now + LEASE_MS).toISOString(), new Date(now).toISOString()).run();
  if (!acquired.meta.changes) return { status: "duplicate-or-busy" as const };

  let failure: string | null = null;
  try {
    const url = league === "NFL" ? env.NFL_FEED_URL : env.NBA_FEED_URL;
    const source = league === "NFL" ? env.NFL_FEED_SOURCE_ID : env.NBA_FEED_SOURCE_ID;
    if (!url || !sourceIdentity(source)) failure = "UNCONFIGURED";
    else {
      const result = await runScheduledSportsJob(cron, env, { leagues: [league], settle: false, fence: { league, owner } });
      if (result.errors.length || !result.ingestedLeagues.includes(league)) {
        failure = "INGESTION_FAILED";
        console.error("MAX-SPORTS ingestion failed", { league, errors: result.errors });
      }
    }
  } catch {
    failure = "INGESTION_FAILED";
  }
  const finishedAt = new Date().toISOString();
  const finished = await env.DB.prepare(`UPDATE sports_ingestion_state SET lease_owner=NULL,lease_expires_at=NULL,
    last_status=?,last_error=?,last_success_at=CASE WHEN ?='success' THEN ? ELSE last_success_at END
    WHERE league=? AND lease_owner=? AND lease_expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')`)
    .bind(failure ? "failed" : "success", failure, failure ? "failed" : "success", finishedAt, league, owner).run();
  if (!finished.meta.changes) return { status: "lease-lost" as const };
  return { status: failure ? "failed" as const : "success" as const, error: failure };
}

export function receiptFreshness(lastSuccess: string | null, targetSeconds: string | undefined, now = Date.now()) {
  const target = Number(targetSeconds);
  const last = lastSuccess ? Date.parse(lastSuccess) : NaN;
  if (!Number.isFinite(last) || !Number.isInteger(target) || target < 1 || target > 2_592_000 || last > now) return "unknown";
  return now - last <= target * 1000 ? "within-target" : "late";
}
