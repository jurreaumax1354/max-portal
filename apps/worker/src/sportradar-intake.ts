/** Trial schedule intake only. No qualification, catalog writes or scheduling. */
import { z } from "zod";
import { sourceTimestamp } from "../../../services/sports-data/provenance.js";
import { fetchFeed } from "./scheduled.js";
import type { IntakeLeague } from "./balldontlie-intake.js";

const id = z.string().regex(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i);
const team = z.object({ id, name: z.string().min(1).max(100), alias: z.string().min(1).max(20) });
const score = z.number().int().nonnegative().safe().nullable().optional();
const game = z.object({ id, status: z.string().min(1).max(80), scheduled: z.string().nullable().optional(), deleted: z.boolean().optional(),
  home: team, away: team, home_points: score, away_points: score,
  scoring: z.object({ home_points: score, away_points: score }).nullable().optional(),
  season: z.object({ year: z.number().int().min(1900).max(2200) }).nullable().optional() });
const nflPage = z.object({ year: z.number().int().min(1900).max(2200), weeks: z.array(z.object({ games: z.array(game).max(100) })).max(10) });
const nbaPage = z.object({ league: z.object({ alias: z.literal("NBA") }), games: z.array(game).max(100) });

export type SportradarObservation = {
  provider: "sportradar"; league: IntakeLeague; eventId: string; season: number | null;
  home: { id: string; name: string; alias: string }; away: { id: string; name: string; alias: string };
  scheduledAt: string | null; providerStatus: string; deleted: boolean | null;
  homeScore: number | null; awayScore: number | null; sourceUpdatedAt: null; receivedAt: string;
};

/** NFL covers the current week; NBA covers the provider's league-defined day. */
export async function fetchSportradarSchedule(league: IntakeLeague, apiKey: string, nbaDate?: string): Promise<{ coverage: "unverified"; events: SportradarObservation[] }> {
  if (!(league === "NFL" || league === "NBA") || (league === "NFL" && nbaDate !== undefined) || (league === "NBA" && (typeof nbaDate !== "string" || !/^\d{4}-\d\d-\d\d$/.test(nbaDate)))) throw new Error("Invalid provider query");
  if (league === "NBA") sourceTimestamp(`${nbaDate}T00:00:00Z`);
  if (typeof apiKey !== "string" || !apiKey.trim() || apiKey.length > 1024 || /[\u0000-\u001f]/.test(apiKey)) throw new Error("Provider key unavailable");
  const path = league === "NFL" ? "/nfl/official/trial/v7/en/games/current_week/schedule.json" : `/nba/trial/v8/en/games/${nbaDate!.replaceAll("-", "/")}/schedule.json`;
  const result = await fetchFeed(`https://api.sportradar.com${path}`, { "x-api-key": apiKey }, 1_048_576);
  const parsed = league === "NFL" ? nflPage.safeParse(result.data) : nbaPage.safeParse(result.data);
  if (!parsed.success) throw new Error("Invalid provider response");
  const receivedAt = new Date().toISOString(), seen = new Set<string>();
  const rows = "weeks" in parsed.data ? parsed.data.weeks.flatMap(week => week.games) : parsed.data.games;
  const nflYear = "year" in parsed.data ? parsed.data.year : null;
  if (rows.length > 200) throw new Error("Provider event limit exceeded");
  const events = rows.map(row => {
    if (row.home.id === row.away.id || seen.has(row.id)) throw new Error("Conflicting provider event");
    seen.add(row.id);
    return { provider: "sportradar" as const, league, eventId: row.id, season: league === "NFL" ? nflYear : row.season?.year ?? null,
      home: row.home, away: row.away, scheduledAt: sourceTimestamp(row.scheduled ?? undefined), providerStatus: row.status, deleted: row.deleted ?? null,
      homeScore: league === "NFL" ? row.scoring?.home_points ?? null : row.home_points ?? null,
      awayScore: league === "NFL" ? row.scoring?.away_points ?? null : row.away_points ?? null, sourceUpdatedAt: null, receivedAt };
  });
  return { coverage: "unverified", events };
}
