import { seedLegacyGame } from "./sports-history.fixture.js";
import { backfillGrades } from "../../../services/sports-accuracy/history.js";
import { SportsAccuracyService } from "../../../services/sports-accuracy/service.js";
export const observation = {
  gameId: "research",
  source: "synthetic",
  reference: "fixture://one",
  observedAt: "2020-01-01T00:00:00.000Z",
  retrievedAt: "2020-01-02T00:00:00.000Z",
  expiresAt: "2099-01-01T00:00:00.000Z",
  complete: true,
  sufficient: true,
  payload: { b: 2, a: 1 },
};
export const forecast = {
  gameId: "research",
  id: "run",
  decision: "fixture-forecast" as const,
  seed: 123,
  observations: [
    observation,
    { ...observation, source: "second", reference: "fixture://two" },
  ],
};
export const abstain = {
  gameId: "research",
  id: "skip",
  decision: "abstain" as const,
  reason: "Research only",
  observations: [observation],
};
export async function setup(db: D1Database) {
  await seedLegacyGame(db);
  await backfillGrades(db, "fixture");
  await db
    .prepare(
      `INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season) VALUES('research','league_nfl','h','a','2099-01-02T00:00:00.000Z',2099)`,
    )
    .run();
}
export async function settle(db: D1Database) {
  await db
    .prepare(
      `UPDATE sports_games SET status='final',home_score=21,away_score=7 WHERE id='research'`,
    )
    .run();
  await new SportsAccuracyService(db).settleGame("research");
  return backfillGrades(db, "research");
}
