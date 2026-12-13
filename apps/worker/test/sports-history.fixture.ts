import { SportsAccuracyService } from "../../../services/sports-accuracy/service.js";

/** Synthetic only: two independent prediction versions, both favoring home. */
export async function seedLegacyGame(db: D1Database) {
  await db.batch([
    db.prepare(`INSERT INTO sports_teams(id,league_id,name,city,abbreviation) VALUES
      ('h','league_nfl','Home','Fixture','H'),('a','league_nfl','Away','Fixture','A')`),
    db.prepare(`INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season,status,home_score,away_score)
      VALUES('fixture','league_nfl','h','a','2020-01-02T00:00:00.000Z',2020,'final',21,7)`),
    db.prepare(`INSERT INTO sports_predictions(id,game_id,model_version,version_number,home_win_probability,away_win_probability,
      projected_spread,projected_total,projected_home_score,projected_away_score,confidence,active,created_at) VALUES
      ('p1','fixture','synthetic',1,0.6,0.4,-3,45,24,21,0.55,0,'2020-01-01T00:00:00.000Z'),
      ('p2','fixture','synthetic',2,0.7,0.3,-3,45,24,21,0.55,1,'2020-01-01T01:00:00.000Z')`),
  ]);
  return new SportsAccuracyService(db).settleGame("fixture");
}

export const amend = "correct sports result fixture legacy:fixture r2 3-7 fixture://result/v2 Scoring amendment";
