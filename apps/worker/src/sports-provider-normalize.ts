/** Candidate observations remain unqualified until independently mapped and reviewed. */
import type { ProviderGameObservation } from "./balldontlie-intake.js";
import type { SportsDbObservation } from "./thesportsdb-intake.js";
import type { OddsApiObservation } from "./odds-api-intake.js";
import type { SportradarObservation } from "./sportradar-intake.js";

export type CandidateObservation = ProviderGameObservation | SportsDbObservation | OddsApiObservation | SportradarObservation;
export type NormalizedCandidate = {
  provider: CandidateObservation["provider"]; league: CandidateObservation["league"]; sourceEventId: string;
  season: string | null; home: { sourceTeamId: string | null; name: string; canonicalTeamId: null };
  away: { sourceTeamId: string | null; name: string; canonicalTeamId: null };
  scheduledAt: string | null; sourceStartText: string | null; sourceStatus: string | null;
  homeScore: number | null; awayScore: number | null; sourceUpdatedAt: string | null; receivedAt: string;
  deleted: boolean | null; canonicalGameId: null; qualification: "unverified";
};

export function normalizeCandidate(source: CandidateObservation): NormalizedCandidate {
  const team = (sourceTeamId: string | null, name: string) => ({ sourceTeamId, name, canonicalTeamId: null });
  const common = { provider: source.provider, league: source.league, sourceEventId: source.eventId,
    scheduledAt: source.scheduledAt, homeScore: source.homeScore, awayScore: source.awayScore,
    sourceUpdatedAt: source.sourceUpdatedAt, receivedAt: source.receivedAt, canonicalGameId: null,
    qualification: "unverified" as const };
  switch (source.provider) {
    case "balldontlie": return { ...common, season: String(source.season), home: team(source.home.id, source.home.name), away: team(source.away.id, source.away.name), sourceStartText: null, sourceStatus: source.status, deleted: null };
    case "thesportsdb": return { ...common, season: source.season, home: team(source.home.id, source.home.name), away: team(source.away.id, source.away.name), sourceStartText: source.sourceStartText, sourceStatus: source.providerStatus, deleted: null };
    case "the-odds-api": return { ...common, season: null, home: team(null, source.homeName), away: team(null, source.awayName), sourceStartText: null, sourceStatus: source.completed ? "completed" : "not_completed", deleted: null };
    case "sportradar": return { ...common, season: source.season === null ? null : String(source.season), home: team(source.home.id, source.home.name), away: team(source.away.id, source.away.name), sourceStartText: null, sourceStatus: source.providerStatus, deleted: source.deleted };
  }
}
