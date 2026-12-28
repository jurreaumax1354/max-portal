import type { RawNbaPayload, SportsDataBundle } from "../types.js";
import { SportsDataWriteRepository } from "../repository.js";
import { sourceIdentity, sourceTimestamp } from "../provenance.js";

const leagueId = "league_nba";
const teamId = (id: string) => `nba_team_${id}`;
const gameId = (id: string) => `nba_${id}`;
const playerId = (id: string) => `nba_player_${id}`;

export class NbaDataProvider {
  constructor(private readonly writer: SportsDataWriteRepository) {}
  async ingest(payload: RawNbaPayload, source?: string) {
    const sourceId = sourceIdentity(source);
    if (!Number.isInteger(payload.season) || payload.season < 1900 || payload.season > 2200) throw new Error("Invalid NBA season");
    const ids = new Set(payload.teams.map((team) => team.teamId));
    if (ids.size !== payload.teams.length || payload.teams.some((team) => !team.teamId || !team.triCode || !team.city || !team.name)) throw new Error("Invalid or duplicate NBA team");
    if (new Set(payload.games.map((game) => game.gameId)).size !== payload.games.length) throw new Error("Duplicate NBA event ID");
    const bundle: SportsDataBundle = {
      league: { id: leagueId, code: "NBA", name: "National Basketball Association", sport: "basketball" },
      teams: payload.teams.map((t) => ({ id: teamId(t.teamId), leagueId, name: t.name, city: t.city, abbreviation: t.triCode, conferenceName: t.conference ?? null, divisionName: t.division ?? null })),
      games: payload.games.map((g) => {
        if (typeof g.gameId !== "string" || !g.gameId.trim()) throw new Error("Invalid NBA event ID");
        if (!ids.has(g.homeTeamId) || !ids.has(g.awayTeamId) || g.homeTeamId === g.awayTeamId) throw new Error("NBA game references an unknown or duplicate team");
        const date = new Date(g.tipoffIso); if (!Number.isFinite(date.getTime())) throw new Error("Invalid NBA tipoff timestamp");
        return { id: gameId(g.gameId), leagueId, homeTeamId: teamId(g.homeTeamId), awayTeamId: teamId(g.awayTeamId), gameDate: date.toISOString(), season: payload.season, weekNumber: null, status: g.statusText, homeScore: g.homeScore ?? null, awayScore: g.awayScore ?? null, sourceId, sourceEventId: g.gameId, sourceUpdatedAt: sourceTimestamp(g.sourceUpdatedAt) };
      }),
      players: payload.players.map((p) => { if (!ids.has(p.teamId)) throw new Error("NBA player references an unknown team"); return { id: playerId(p.playerId), teamId: teamId(p.teamId), leagueId, fullName: p.fullName, position: p.position, jerseyNumber: p.jerseyNumber ?? null, status: p.rosterStatus }; }),
      standings: payload.standings.map((s) => { if (!ids.has(s.teamId)) throw new Error("NBA standings references an unknown team"); return { id: `nba_standing_${payload.season}_${s.standingId}`, leagueId, teamId: teamId(s.teamId), season: payload.season, wins: s.wins, losses: s.losses, ties: 0, winPct: s.winPct, divisionRank: s.divisionRank ?? null, conferenceRank: s.conferenceRank ?? null }; }),
      injuries: payload.injuries.map((i) => { if (!ids.has(i.teamId)) throw new Error("NBA injury references an unknown team"); const date = new Date(i.lastUpdated); if (!Number.isFinite(date.getTime())) throw new Error("Invalid NBA injury timestamp"); return { id: `nba_injury_${i.injuryId}`, playerId: playerId(i.playerId), teamId: teamId(i.teamId), leagueId, status: i.gameStatus, injuryType: i.reason, updatedAt: date.toISOString() }; }),
    };
    return this.writer.upsert(bundle);
  }
}
