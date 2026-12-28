import type { RawNflPayload, SportsDataBundle } from "../types.js";
import { SportsDataWriteRepository } from "../repository.js";
import { sourceIdentity, sourceTimestamp } from "../provenance.js";

const leagueId = "league_nfl";
const teamId = (id: string) => `nfl_team_${id}`;
const gameId = (id: string) => `nfl_${id}`;
const playerId = (id: string) => `nfl_player_${id}`;

export class NflDataProvider {
  constructor(private readonly writer: SportsDataWriteRepository) {}
  async ingest(payload: RawNflPayload, source?: string) {
    const sourceId = sourceIdentity(source);
    if (!Number.isInteger(payload.season) || payload.season < 1900 || payload.season > 2200) throw new Error("Invalid NFL season");
    const ids = new Set(payload.teams.map((team) => team.externalId));
    if (ids.size !== payload.teams.length || payload.teams.some((team) => !team.externalId || !team.abbr || !team.city || !team.nickname)) throw new Error("Invalid or duplicate NFL team");
    if (new Set(payload.games.map((game) => game.externalId)).size !== payload.games.length) throw new Error("Duplicate NFL event ID");
    const bundle: SportsDataBundle = {
      league: { id: leagueId, code: "NFL", name: "National Football League", sport: "football" },
      teams: payload.teams.map((t) => ({ id: teamId(t.externalId), leagueId, name: t.nickname, city: t.city, abbreviation: t.abbr, conferenceName: t.conference ?? null, divisionName: t.division ?? null })),
      games: payload.games.map((g) => {
        if (typeof g.externalId !== "string" || !g.externalId.trim()) throw new Error("Invalid NFL event ID");
        if (!ids.has(g.homeTeamExternalId) || !ids.has(g.awayTeamExternalId) || g.homeTeamExternalId === g.awayTeamExternalId) throw new Error("NFL game references an unknown or duplicate team");
        const date = new Date(g.kickoffIso); if (!Number.isFinite(date.getTime())) throw new Error("Invalid NFL kickoff timestamp");
        return { id: gameId(g.externalId), leagueId, homeTeamId: teamId(g.homeTeamExternalId), awayTeamId: teamId(g.awayTeamExternalId), gameDate: date.toISOString(), season: payload.season, weekNumber: g.week ?? null, status: g.state, homeScore: g.homePoints ?? null, awayScore: g.awayPoints ?? null, sourceId, sourceEventId: g.externalId, sourceUpdatedAt: sourceTimestamp(g.sourceUpdatedAt) };
      }),
      players: payload.players.map((p) => { if (!ids.has(p.teamExternalId)) throw new Error("NFL player references an unknown team"); return { id: playerId(p.externalId), teamId: teamId(p.teamExternalId), leagueId, fullName: p.name, position: p.pos, jerseyNumber: p.jersey ?? null, status: p.availability }; }),
      standings: payload.standings.map((s) => { if (!ids.has(s.teamExternalId)) throw new Error("NFL standings references an unknown team"); return { id: `nfl_standing_${payload.season}_${s.externalId}`, leagueId, teamId: teamId(s.teamExternalId), season: payload.season, wins: s.w, losses: s.l, ties: s.t ?? 0, winPct: s.pct, divisionRank: s.divRank ?? null, conferenceRank: s.confRank ?? null }; }),
      injuries: payload.injuries.map((i) => { if (!ids.has(i.teamExternalId)) throw new Error("NFL injury references an unknown team"); const date = new Date(i.reportedAt); if (!Number.isFinite(date.getTime())) throw new Error("Invalid NFL injury timestamp"); return { id: `nfl_injury_${i.externalId}`, playerId: playerId(i.playerExternalId), teamId: teamId(i.teamExternalId), leagueId, status: i.designation, injuryType: i.bodyPart, updatedAt: date.toISOString() }; }),
    };
    return this.writer.upsert(bundle);
  }
}
