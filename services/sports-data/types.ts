export interface RawNflPayload {
  season: number;
  teams: Array<{ externalId: string; city: string; nickname: string; abbr: string; conference?: string; division?: string }>;
  games: Array<{ externalId: string; homeTeamExternalId: string; awayTeamExternalId: string; kickoffIso: string; week?: number; state: string; homePoints?: number; awayPoints?: number; sourceUpdatedAt?: string }>;
  players: Array<{ externalId: string; teamExternalId: string; name: string; pos: string; jersey?: number; availability: string }>;
  standings: Array<{ externalId: string; teamExternalId: string; w: number; l: number; t?: number; pct: number; divRank?: number; confRank?: number }>;
  injuries: Array<{ externalId: string; playerExternalId: string; teamExternalId: string; designation: string; bodyPart: string; reportedAt: string }>;
}
export interface RawNbaPayload {
  season: number;
  teams: Array<{ teamId: string; city: string; name: string; triCode: string; conference?: string; division?: string }>;
  games: Array<{ gameId: string; homeTeamId: string; awayTeamId: string; tipoffIso: string; statusText: string; homeScore?: number; awayScore?: number; sourceUpdatedAt?: string }>;
  players: Array<{ playerId: string; teamId: string; fullName: string; position: string; jerseyNumber?: number; rosterStatus: string }>;
  standings: Array<{ standingId: string; teamId: string; wins: number; losses: number; winPct: number; divisionRank?: number; conferenceRank?: number }>;
  injuries: Array<{ injuryId: string; playerId: string; teamId: string; gameStatus: string; reason: string; lastUpdated: string }>;
}
export interface SportsDataBundle {
  league: { id: string; code: "NFL" | "NBA"; name: string; sport: string };
  teams: Array<{ id: string; leagueId: string; name: string; city: string; abbreviation: string; conferenceName: string | null; divisionName: string | null }>;
  games: Array<{ id: string; leagueId: string; homeTeamId: string; awayTeamId: string; gameDate: string; season: number; weekNumber: number | null; status: string; homeScore: number | null; awayScore: number | null; sourceId?: string | null; sourceEventId?: string | null; sourceUpdatedAt?: string | null }>;
  players: Array<{ id: string; teamId: string; leagueId: string; fullName: string; position: string; jerseyNumber: number | null; status: string }>;
  standings: Array<{ id: string; leagueId: string; teamId: string; season: number; wins: number; losses: number; ties: number; winPct: number; divisionRank: number | null; conferenceRank: number | null }>;
  injuries: Array<{ id: string; playerId: string; teamId: string; leagueId: string; status: string; injuryType: string; updatedAt: string }>;
}
export interface IngestCounts { teamsUpserted: number; gamesUpserted: number; playersUpserted: number; standingsUpserted: number; injuriesUpserted: number }
