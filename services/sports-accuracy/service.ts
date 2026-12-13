import { normalizedSpreadSql } from "./spread.js";

export interface SportsAccuracyRecord {
  id: string;
  predictionId: string;
  predictionVersionId: string;
  gameId: string;
  homeTeamId: string;
  awayTeamId: string;
  modelVersion: string;
  predictedHomeWinProb: number;
  predictedSpread: number;
  predictedTotal: number;
  confidence: number;
  actualHomeScore: number;
  actualAwayScore: number;
  winCorrect: boolean;
  spreadError: number;
  spreadAccurate: boolean;
  totalError: number;
  totalAccurate: boolean;
  brierScore: number;
  settledAt: string;
}

interface GameRow {
  id: string;
  home_team_id: string;
  away_team_id: string;
  home_score: number | null;
  away_score: number | null;
  status: string;
  game_date: string;
}

interface PredictionVersionJoinRow {
  prediction_id: string;
  version_id: string;
  model_version: string;
  home_win_prob: number;
  projected_spread: number | null;
  projected_total: number;
  confidence: number;
}

export function gradePrediction(
  prediction: { homeWinProbability: number; projectedSpread: number; projectedTotal: number },
  homeScore: number,
  awayScore: number,
) {
  const actualMarginHome = homeScore - awayScore;
  const actualTotal = homeScore + awayScore;
  const homeWon = actualMarginHome > 0;
  const actualOutcome = actualMarginHome > 0 ? 1 : actualMarginHome === 0 ? 0.5 : 0;
  const predictedHomeWin = prediction.homeWinProbability >= 0.5;
  const winCorrect = actualMarginHome !== 0 && predictedHomeWin === homeWon;
  // A negative projected spread favors the home team, so negate it to get the expected home margin.
  const expectedMarginHome = -prediction.projectedSpread;
  const spreadError = Number(Math.abs(actualMarginHome - expectedMarginHome).toFixed(3));
  const spreadAccurate = spreadError <= 3.5;
  const totalError = Number(Math.abs(actualTotal - prediction.projectedTotal).toFixed(3));
  const totalAccurate = totalError <= 4.5;
  const brierScore = Number(Math.pow(prediction.homeWinProbability - actualOutcome, 2).toFixed(4));
  return { winCorrect, spreadError, spreadAccurate, totalError, totalAccurate, brierScore };
}

/** Returns newly settled versions only. Corrections require a separate authorized operation. */
export class SportsAccuracyService {
  constructor(private readonly db: D1Database) {}

  async settleGame(gameId: string): Promise<SportsAccuracyRecord[]> {
    const game = await this.db
      .prepare(
        `SELECT id, home_team_id, away_team_id, home_score, away_score, status, game_date
         FROM sports_games WHERE id = ?`,
      )
      .bind(gameId)
      .first<GameRow>();

    if (!game || game.status !== "final" || game.home_score === null || game.away_score === null) {
      throw new Error(`Game ${gameId} is not final with valid scores`);
    }

    const versionsResult = await this.db
      .prepare(
        `SELECT
           p.id AS prediction_id,
           pv.id AS version_id,
           pv.model_version,
           pv.home_win_probability AS home_win_prob,
           ${normalizedSpreadSql("pv")} AS projected_spread,
           pv.projected_total,
           pv.confidence
         FROM sports_predictions p
         INNER JOIN sports_prediction_versions pv ON pv.prediction_id = p.id
         WHERE p.game_id = ? AND julianday(pv.created_at) < julianday(?)`,
      )
      .bind(gameId, game.game_date)
      .all<PredictionVersionJoinRow>();

    const settledAt = new Date().toISOString();
    const settled: SportsAccuracyRecord[] = [];

    if (versionsResult.results.some((row) => row.projected_spread === null)) {
      throw new Error(`Cannot determine the spread convention for game ${gameId}`);
    }

    for (const row of versionsResult.results) {
      if (row.projected_spread === null) throw new Error("Spread convention is unknown");
      const { winCorrect, spreadError, spreadAccurate, totalError, totalAccurate, brierScore } = gradePrediction({
        homeWinProbability: row.home_win_prob, projectedSpread: row.projected_spread, projectedTotal: row.projected_total,
      }, game.home_score, game.away_score);
      const accuracyId = `acc_${row.version_id}`;

      const write = await this.db
        .prepare(
          `INSERT INTO sports_accuracy (
             id, prediction_id, prediction_version_id, game_id, home_team_id, away_team_id,
             model_version, predicted_home_win_prob, predicted_spread, predicted_total, confidence,
             actual_home_score, actual_away_score, win_correct, spread_error, spread_accurate,
             total_error, total_accurate, brier_score, settled_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(prediction_version_id) DO NOTHING`,
        )
        .bind(
          accuracyId,
          row.prediction_id,
          row.version_id,
          game.id,
          game.home_team_id,
          game.away_team_id,
          row.model_version,
          row.home_win_prob,
          row.projected_spread,
          row.projected_total,
          row.confidence,
          game.home_score,
          game.away_score,
          winCorrect ? 1 : 0,
          spreadError,
          spreadAccurate ? 1 : 0,
          totalError,
          totalAccurate ? 1 : 0,
          brierScore,
          settledAt,
        )
        .run();

      // A concurrent settlement or a newer final score must never replace an earlier grade.
      if (write.meta?.changes === 0) continue;
      settled.push({
        id: accuracyId,
        predictionId: row.prediction_id,
        predictionVersionId: row.version_id,
        gameId: game.id,
        homeTeamId: game.home_team_id,
        awayTeamId: game.away_team_id,
        modelVersion: row.model_version,
        predictedHomeWinProb: row.home_win_prob,
        predictedSpread: row.projected_spread,
        predictedTotal: row.projected_total,
        confidence: row.confidence,
        actualHomeScore: game.home_score,
        actualAwayScore: game.away_score,
        winCorrect,
        spreadError,
        spreadAccurate,
        totalError,
        totalAccurate,
        brierScore,
        settledAt,
      });
    }

    return settled;
  }
}
