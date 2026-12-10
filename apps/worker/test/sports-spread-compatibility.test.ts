import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import type { Env } from "../src/types";
import { sportsApi } from "../src/routes/sports";
import { invokeSportsCommand } from "../src/bemax/sports-orchestrator";
import { SportsAccuracyService } from "../../../services/sports-accuracy/service";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const read = async (path: string) => (await sportsApi(new Request(`https://portal.test${path}`), bindings))!;

beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  const today = new Date().toISOString().slice(0, 10);
  await bindings.DB.batch([
    bindings.DB.prepare("INSERT INTO sports_teams(id,league_id,name,city,abbreviation) VALUES('spread_home','league_nfl','Home','Test','HOM'),('spread_away','league_nfl','Away','Test','AWY')"),
    bindings.DB.prepare("INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season,status,home_score,away_score) VALUES('spread_game','league_nfl','spread_home','spread_away',?,2026,'final',105,100),('spread_grade','league_nfl','spread_home','spread_away',?,2026,'final',27,24)").bind(`${today}T00:00:00Z`, "2099-01-01T00:00:00Z"),
    bindings.DB.prepare("INSERT INTO sports_simulations(id,game_id,runs,seed,home_win_probability,away_win_probability,projected_home_score,projected_away_score,projected_spread,projected_total,created_at) VALUES('spread_sim','spread_game',100,1,0.6,0.4,100,95,5,195,'2026-01-01T00:00:00Z')"),
    bindings.DB.prepare(`INSERT INTO sports_predictions(id,game_id,model_version,version_number,home_win_probability,away_win_probability,projected_spread,projected_total,projected_home_score,projected_away_score,confidence,active,created_at) VALUES
      ('spread_old','spread_game','legacy',1,0.6,0.4,5,195,100,95,0.99,1,'2020-01-01T00:00:00Z'),
      ('spread_new','spread_game','modern',1,0.4,0.6,4,44,20,24,0.55,1,'2020-01-01T00:00:00Z'),
      ('spread_old_away','spread_game','legacy-away',1,0.4,0.6,-4,44,20,24,0.55,1,'2020-01-01T00:00:00Z'),
      ('spread_even','spread_game','even',1,0.5,0.5,0,40,20,20,0.55,1,'2020-01-01T00:00:00Z'),
      ('spread_unknown','spread_game','unknown',1,0.6,0.4,7,42,22,20,0.55,1,'2020-01-01T00:00:00Z'),
      ('spread_grade_old','spread_grade','legacy',1,0.6,0.4,3,45,24,21,0.55,1,'2020-01-01T00:00:00Z')`),
  ]);
  const accuracy = `INSERT INTO sports_accuracy(id,prediction_id,prediction_version_id,game_id,home_team_id,away_team_id,model_version,predicted_home_win_prob,predicted_spread,predicted_total,confidence,actual_home_score,actual_away_score,win_correct,spread_error,spread_accurate,total_error,total_accurate,brier_score,settled_at) VALUES(?,?,?,'spread_game','spread_home','spread_away',?,0.6,?,195,0.55,105,100,1,10,0,10,0,0.16,'2026-01-01T00:00:00Z')`;
  await bindings.DB.batch([
    bindings.DB.prepare(accuracy).bind("spread_acc_old", "spread_old", "pred_version_spread_old", "legacy", 5),
    bindings.DB.prepare(accuracy).bind("spread_acc_unknown", "spread_unknown", "pred_version_spread_unknown", "unknown", 7),
  ]);
});

it("normalizes supported legacy and current spreads while preserving unclassifiable records", async () => {
  const old = await (await read("/api/sports/predictions/spread_old")).json() as { projectedSpread: number };
  const modern = await (await read("/api/sports/predictions/spread_new")).json() as { projectedSpread: number };
  const unknown = await (await read("/api/sports/predictions/spread_unknown")).json() as { projectedSpread: number | null };
  expect(old.projectedSpread).toBe(-5);
  expect(modern.projectedSpread).toBe(4);
  expect((await (await read("/api/sports/predictions/spread_old_away")).json() as { projectedSpread: number }).projectedSpread).toBe(4);
  expect((await (await read("/api/sports/predictions/spread_even")).json() as { projectedSpread: number }).projectedSpread).toBe(0);
  expect(unknown.projectedSpread).toBeNull();
  expect((await (await read("/api/sports/simulations/spread_sim")).json() as { projectedSpread: number }).projectedSpread).toBe(-5);
  const history = await (await read("/api/sports/history?gameId=spread_game")).json() as { predictions: { id: string; projectedSpread: number | null }[] };
  expect(history.predictions.find(p => p.id === "spread_old")?.projectedSpread).toBe(-5);
  const highest = await (await invokeSportsCommand(bindings, { toolId: "sports.highest", input: { league: "NFL" } })).json() as { prediction: { projectedSpread: number } };
  expect(highest.prediction.projectedSpread).toBe(-5);
  const metrics = await (await read("/api/sports/accuracy")).json() as { sampleSize: number; spreadSampleSize: number; spreadAccuracy: number };
  expect(metrics).toMatchObject({ sampleSize: 2, spreadSampleSize: 1, spreadAccuracy: 1 });
  const commandMetrics = await (await invokeSportsCommand(bindings, { toolId: "sports.accuracy", input: {} })).json();
  expect(commandMetrics).toMatchObject({ sampleSize: 2, spreadSampleSize: 1, spreadAccuracy: 1 });
  expect(await bindings.DB.prepare("SELECT projected_spread FROM sports_predictions WHERE id='spread_old'").first("projected_spread")).toBe(5);
  expect(await bindings.DB.prepare("SELECT spread_accurate FROM sports_accuracy WHERE id='spread_acc_old'").first("spread_accurate")).toBe(0);
  const [graded] = await new SportsAccuracyService(bindings.DB).settleGame("spread_grade");
  expect(graded).toMatchObject({ predictedSpread: -3, spreadError: 0, spreadAccurate: true });
  await expect(new SportsAccuracyService(bindings.DB).settleGame("spread_game")).rejects.toThrow("Cannot determine the spread convention");
  expect(await bindings.DB.prepare("SELECT COUNT(*) AS count FROM sports_accuracy WHERE game_id='spread_game'").first("count")).toBe(2);
});
