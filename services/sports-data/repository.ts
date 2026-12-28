import type { SportsDataBundle, IngestCounts } from "./types.js";

/** Writes normalized provider rows to the existing MAX-SPORTS D1 schema. */
export class SportsDataWriteRepository {
  constructor(private readonly db: D1Database, private readonly fence?: { league: "NFL" | "NBA"; owner: string }) {}

  async upsert(bundle: SportsDataBundle): Promise<IngestCounts> {
    const { league, teams, games, players, standings, injuries } = bundle;
    if (this.fence && league.code !== this.fence.league) throw new Error("Sports ingestion lease league mismatch");
    const receivedAt = new Date().toISOString();
    const statements = [
      this.db.prepare("INSERT INTO sports_leagues(id,code,name,sport) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET code=excluded.code,name=excluded.name,sport=excluded.sport").bind(league.id, league.code, league.name, league.sport),
      ...teams.map((row) => this.db.prepare("INSERT INTO sports_teams(id,league_id,name,city,abbreviation,conference_name,division_name) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET league_id=excluded.league_id,name=excluded.name,city=excluded.city,abbreviation=excluded.abbreviation,conference_name=excluded.conference_name,division_name=excluded.division_name").bind(row.id,row.leagueId,row.name,row.city,row.abbreviation,row.conferenceName,row.divisionName)),
      ...games.map((row) => this.db.prepare(`INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season,week_number,status,home_score,away_score,source_id,source_event_id,source_updated_at,ingested_at,last_ingested_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        league_id=excluded.league_id,home_team_id=excluded.home_team_id,away_team_id=excluded.away_team_id,game_date=excluded.game_date,season=excluded.season,week_number=excluded.week_number,status=excluded.status,home_score=excluded.home_score,away_score=excluded.away_score,
        ingested_at=CASE WHEN sports_games.source_id IS excluded.source_id AND sports_games.source_event_id IS excluded.source_event_id THEN COALESCE(sports_games.ingested_at,excluded.ingested_at) ELSE excluded.ingested_at END,
        source_id=excluded.source_id,source_event_id=excluded.source_event_id,source_updated_at=excluded.source_updated_at,last_ingested_at=excluded.last_ingested_at
        WHERE sports_games.source_id IS excluded.source_id
          AND (sports_games.source_event_id IS excluded.source_event_id OR (sports_games.source_id IS NULL AND sports_games.source_event_id IS NULL))
          AND (sports_games.source_updated_at IS NULL OR (excluded.source_updated_at IS NOT NULL AND excluded.source_updated_at >= sports_games.source_updated_at))`).bind(row.id,row.leagueId,row.homeTeamId,row.awayTeamId,row.gameDate,row.season,row.weekNumber,row.status,row.homeScore,row.awayScore,row.sourceId ?? null,row.sourceEventId ?? null,row.sourceUpdatedAt ?? null,receivedAt,receivedAt)),
      ...players.map((row) => this.db.prepare("INSERT INTO sports_players(id,team_id,league_id,full_name,position,jersey_number,status) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET team_id=excluded.team_id,league_id=excluded.league_id,full_name=excluded.full_name,position=excluded.position,jersey_number=excluded.jersey_number,status=excluded.status").bind(row.id,row.teamId,row.leagueId,row.fullName,row.position,row.jerseyNumber,row.status)),
      ...standings.map((row) => this.db.prepare("INSERT INTO sports_standings(id,league_id,team_id,season,wins,losses,ties,win_pct,division_rank,conference_rank) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET league_id=excluded.league_id,team_id=excluded.team_id,season=excluded.season,wins=excluded.wins,losses=excluded.losses,ties=excluded.ties,win_pct=excluded.win_pct,division_rank=excluded.division_rank,conference_rank=excluded.conference_rank").bind(row.id,row.leagueId,row.teamId,row.season,row.wins,row.losses,row.ties,row.winPct,row.divisionRank,row.conferenceRank)),
      ...injuries.map((row) => this.db.prepare("INSERT INTO sports_injuries(id,player_id,team_id,league_id,status,injury_type,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET player_id=excluded.player_id,team_id=excluded.team_id,league_id=excluded.league_id,status=excluded.status,injury_type=excluded.injury_type,updated_at=excluded.updated_at").bind(row.id,row.playerId,row.teamId,row.leagueId,row.status,row.injuryType,row.updatedAt)),
    ];
    const guarded = this.fence ? [
      this.db.prepare(`INSERT INTO sports_ingestion_fence(owner,allowed) SELECT ?,CASE WHEN EXISTS (
        SELECT 1 FROM sports_ingestion_state WHERE league=? AND lease_owner=? AND lease_expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
      ) THEN 1 ELSE 0 END`).bind(this.fence.owner, this.fence.league, this.fence.owner),
      ...statements,
      this.db.prepare("DELETE FROM sports_ingestion_fence WHERE owner=?").bind(this.fence.owner),
    ] : statements;
    const results = await this.db.batch(guarded);
    const offset = this.fence ? 1 : 0;
    const gameResults = results.slice(offset + 1 + teams.length, offset + 1 + teams.length + games.length);
    return { teamsUpserted: teams.length, gamesUpserted: gameResults.reduce((sum, result) => sum + result.meta.changes, 0), playersUpserted: players.length, standingsUpserted: standings.length, injuriesUpserted: injuries.length };
  }
}
