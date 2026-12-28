/** Unqualified read-only intake. It never writes to the catalog or runs on a schedule. */
import { z } from "zod";
import { sourceTimestamp } from "../../../services/sports-data/provenance.js";
import { fetchFeed } from "./scheduled.js";

export type IntakeLeague = "NFL" | "NBA";
const states = ["scheduled", "in_progress", "final", "postponed", "canceled", "delayed", "suspended", "abandoned", "unknown"] as const;
const team = z.object({
  id: z.number().int().positive().safe(),
  name: z.string().min(1).max(100),
  abbreviation: z.string().min(1).max(20),
  city: z.string().min(1).max(100).optional(),
  location: z.string().min(1).max(100).optional(),
});
const game = z.object({
  id: z.number().int().positive().safe(),
  season: z.number().int().min(1900).max(2200),
  status_state: z.enum(states),
  home_team: team,
  visitor_team: team,
  date: z.string().nullable().optional(),
  datetime: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
  home_team_score: z.number().int().nonnegative().safe().nullable().optional(),
  visitor_team_score: z.number().int().nonnegative().safe().nullable().optional(),
});
const page = z.object({ data: z.array(game).max(100), meta: z.object({ next_cursor: z.number().int().nonnegative().safe().nullable().optional() }) });

export type ProviderGameObservation = {
  provider: "balldontlie";
  league: IntakeLeague;
  eventId: string;
  season: number;
  home: { id: string; name: string; abbreviation: string; location: string };
  away: { id: string; name: string; abbreviation: string; location: string };
  scheduledAt: string | null;
  status: typeof states[number];
  homeScore: number | null;
  awayScore: number | null;
  sourceUpdatedAt: string | null;
  receivedAt: string;
};

function normalize(league: IntakeLeague, row: z.infer<typeof game>, receivedAt: string): ProviderGameObservation {
  if (row.home_team.id === row.visitor_team.id) throw new Error("Invalid provider matchup");
  const location = (value: z.infer<typeof team>) => {
    const result = league === "NBA" ? value.city : value.location;
    if (!result) throw new Error("Missing provider team location");
    return result;
  };
  const convertTeam = (value: z.infer<typeof team>) => ({ id: String(value.id), name: value.name, abbreviation: value.abbreviation, location: location(value) });
  const scheduledAt = sourceTimestamp((league === "NBA" ? row.datetime : row.date) ?? undefined);
  if (league === "NFL" && !row.updated_at) throw new Error("Missing provider update timestamp");
  const sourceUpdatedAt = league === "NFL" ? sourceTimestamp(row.updated_at ?? undefined) : null;
  const scoresAvailable = ["in_progress", "final", "suspended", "abandoned"].includes(row.status_state);
  return { provider: "balldontlie", league, eventId: String(row.id), season: row.season,
    home: convertTeam(row.home_team), away: convertTeam(row.visitor_team), scheduledAt, status: row.status_state,
    homeScore: scoresAvailable ? row.home_team_score ?? null : null,
    awayScore: scoresAvailable ? row.visitor_team_score ?? null : null,
    sourceUpdatedAt, receivedAt };
}

/** Fetch one UTC calendar date, up to four pages; incomplete or repeated pages fail closed. */
export async function fetchBallDontLieGames(league: IntakeLeague, date: string, apiKey: string): Promise<ProviderGameObservation[]> {
  if (!(league === "NFL" || league === "NBA") || !/^\d{4}-\d\d-\d\d$/.test(date) || sourceTimestamp(`${date}T00:00:00Z`) === null) throw new Error("Invalid provider query");
  if (typeof apiKey !== "string" || !apiKey.trim() || /[\r\n]/.test(apiKey)) throw new Error("Provider key unavailable");
  const observations: ProviderGameObservation[] = [], seenEvents = new Set<string>(), seenCursors = new Set<number>();
  let cursor: number | undefined;
  for (let count = 0; count < 4; count++) {
    const url = new URL(`https://api.balldontlie.io/${league.toLowerCase()}/v1/games`);
    url.searchParams.append("dates[]", date);
    url.searchParams.set("per_page", "100");
    if (cursor !== undefined) url.searchParams.set("cursor", String(cursor));
    const result = await fetchFeed(url.toString(), { Authorization: apiKey }, 1_048_576);
    const parsed = page.safeParse(result.data);
    if (!parsed.success) throw new Error("Invalid provider response");
    const receivedAt = new Date().toISOString();
    for (const row of parsed.data.data) {
      const observation = normalize(league, row, receivedAt);
      if (seenEvents.has(observation.eventId)) throw new Error("Duplicate provider event");
      seenEvents.add(observation.eventId);
      observations.push(observation);
    }
    const next = parsed.data.meta.next_cursor;
    if (next == null) return observations;
    if (seenCursors.has(next) || count === 3) throw new Error("Provider pagination incomplete");
    seenCursors.add(next);
    cursor = next;
  }
  throw new Error("Provider pagination incomplete");
}
