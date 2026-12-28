/** Unqualified read-only scores intake. It does not fetch betting markets or write catalog records. */
import { z } from "zod";
import { sourceTimestamp } from "../../../services/sports-data/provenance.js";
import { fetchFeed } from "./scheduled.js";
import type { IntakeLeague } from "./balldontlie-intake.js";

const item = z.object({
  id: z.string().min(1).max(128), sport_key: z.string(), commence_time: z.string(),
  completed: z.boolean(), home_team: z.string().min(1).max(100), away_team: z.string().min(1).max(100),
  scores: z.array(z.object({ name: z.string().min(1).max(100), score: z.string().regex(/^\d{1,6}$/) })).max(2).nullable(),
  last_update: z.string().nullable(),
});
const scores = z.array(item).max(1000);

export type OddsApiObservation = {
  provider: "the-odds-api"; league: IntakeLeague; eventId: string; homeName: string; awayName: string;
  scheduledAt: string; completed: boolean; homeScore: number | null; awayScore: number | null;
  sourceUpdatedAt: string | null; receivedAt: string;
};

/** One bounded request; quota and provider identities remain separate from catalog authority. */
export async function fetchOddsApiScores(league: IntakeLeague, apiKey: string): Promise<{ events: OddsApiObservation[]; quotaRemaining: number | null; quotaCost: number | null }> {
  if (!(league === "NFL" || league === "NBA")) throw new Error("Invalid provider query");
  if (typeof apiKey !== "string" || !apiKey.trim() || apiKey.length > 1024 || /[\u0000-\u001f]/.test(apiKey)) throw new Error("Provider key unavailable");
  const sport = league === "NFL" ? "americanfootball_nfl" : "basketball_nba";
  const url = new URL(`https://api.the-odds-api.com/v4/sports/${sport}/scores`);
  url.searchParams.set("apiKey", apiKey);
  url.searchParams.set("dateFormat", "iso");
  const result = await fetchFeed(url.toString(), {}, 1_048_576);
  const parsed = scores.safeParse(result.data);
  if (!parsed.success) throw new Error("Invalid provider response");
  const receivedAt = new Date().toISOString(), seen = new Set<string>();
  const events = parsed.data.map(row => {
    if (row.sport_key !== sport || row.home_team === row.away_team || seen.has(row.id)) throw new Error("Conflicting provider event");
    seen.add(row.id);
    const byTeam = new Map<string, number>();
    for (const value of row.scores ?? []) {
      if (![row.home_team, row.away_team].includes(value.name) || byTeam.has(value.name)) throw new Error("Conflicting provider score");
      byTeam.set(value.name, Number(value.score));
    }
    const scheduledAt = sourceTimestamp(row.commence_time);
    if (!scheduledAt) throw new Error("Invalid provider start timestamp");
    return { provider: "the-odds-api" as const, league, eventId: row.id, homeName: row.home_team, awayName: row.away_team,
      scheduledAt, completed: row.completed, homeScore: byTeam.get(row.home_team) ?? null, awayScore: byTeam.get(row.away_team) ?? null,
      sourceUpdatedAt: sourceTimestamp(row.last_update ?? undefined), receivedAt };
  });
  return { events, quotaRemaining: result.quotaRemaining, quotaCost: result.quotaCost };
}
