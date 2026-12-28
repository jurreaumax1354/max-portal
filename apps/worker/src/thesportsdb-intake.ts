/** Free-tier, unqualified intake. No catalog writes, scheduling or coverage claims. */
import { z } from "zod";
import { sourceTimestamp } from "../../../services/sports-data/provenance.js";
import { fetchFeed } from "./scheduled.js";
import type { IntakeLeague } from "./balldontlie-intake.js";

const optionalText = z.string().max(200).nullable().optional();
const event = z.object({
  idEvent: z.string().regex(/^\d{1,20}$/), idLeague: z.string().regex(/^\d{1,20}$/),
  strLeague: z.string().min(1).max(100), strSeason: optionalText,
  idHomeTeam: z.string().regex(/^\d{1,20}$/), idAwayTeam: z.string().regex(/^\d{1,20}$/),
  strHomeTeam: z.string().min(1).max(100), strAwayTeam: z.string().min(1).max(100),
  strTimestamp: optionalText, strStatus: optionalText,
  intHomeScore: optionalText, intAwayScore: optionalText,
});
const payload = z.object({ events: z.array(event).max(3).nullable(), Message: optionalText });

export type SportsDbObservation = {
  provider: "thesportsdb"; league: IntakeLeague; eventId: string; season: string | null;
  home: { id: string; name: string }; away: { id: string; name: string };
  scheduledAt: string | null; sourceStartText: string | null; providerStatus: string | null;
  homeScore: number | null; awayScore: number | null; sourceUpdatedAt: null; receivedAt: string;
};

function score(value: string | null | undefined): number | null {
  if (value == null || value === "") return null;
  if (!/^\d{1,6}$/.test(value)) throw new Error("Invalid provider score");
  return Number(value);
}

/** The free endpoint caps results at three; even a successful result has unverified coverage. */
export async function fetchSportsDbGames(league: IntakeLeague, leagueId: string, date: string): Promise<{ coverage: "unverified"; events: SportsDbObservation[] }> {
  if (!(league === "NFL" || league === "NBA") || !/^\d{1,20}$/.test(leagueId) || !/^\d{4}-\d\d-\d\d$/.test(date)) throw new Error("Invalid provider query");
  sourceTimestamp(`${date}T00:00:00Z`);
  const url = new URL("https://www.thesportsdb.com/api/v1/json/123/eventsday.php");
  url.searchParams.set("d", date);
  url.searchParams.set("l", leagueId);
  const result = await fetchFeed(url.toString(), {}, 131_072);
  const parsed = payload.safeParse(result.data);
  if (!parsed.success || parsed.data.Message) throw new Error("Invalid provider response");
  const receivedAt = new Date().toISOString(), seen = new Set<string>();
  const events = (parsed.data.events ?? []).map(row => {
    if (row.idLeague !== leagueId || row.strLeague !== league || row.idHomeTeam === row.idAwayTeam || seen.has(row.idEvent)) throw new Error("Conflicting provider event");
    seen.add(row.idEvent);
    const start = row.strTimestamp || null;
    const hasTimezone = start !== null && /(?:Z|[+-]\d\d:\d\d)$/.test(start);
    return { provider: "thesportsdb" as const, league, eventId: row.idEvent, season: row.strSeason || null,
      home: { id: row.idHomeTeam, name: row.strHomeTeam }, away: { id: row.idAwayTeam, name: row.strAwayTeam },
      scheduledAt: hasTimezone ? sourceTimestamp(start!) : null, sourceStartText: start, providerStatus: row.strStatus || null,
      homeScore: score(row.intHomeScore), awayScore: score(row.intAwayScore), sourceUpdatedAt: null, receivedAt };
  });
  return { coverage: "unverified", events };
}
