import { normalizedSpreadSql } from "./spread.js";
import { gradePrediction } from "./service.js";

/** Reconcile one game at a time. Do not reinterpret historical metrics or infer an official source. */
export async function backfillGrades(db: D1Database, gameId: string) {
  const rows = (
    await db
      .prepare(
        `SELECT a.id, a.prediction_version_id, a.actual_home_score, a.actual_away_score,
    g.status, g.home_score, g.away_score, ${normalizedSpreadSql("v")} AS handicap,
    (SELECT COUNT(*) FROM sports_prediction_versions pv WHERE pv.game_id=g.id AND julianday(pv.created_at)<julianday(g.game_date)) AS eligible,
    (v.game_id=a.game_id AND v.prediction_id=a.prediction_id AND p.game_id=g.id AND v.model_version=a.model_version
      AND v.home_win_probability=a.predicted_home_win_prob AND v.projected_total=a.predicted_total AND v.confidence=a.confidence
      AND ABS(ABS(v.projected_spread)-ABS(a.predicted_spread))<0.00001
      AND g.home_team_id=a.home_team_id AND g.away_team_id=a.away_team_id AND julianday(a.settled_at) IS NOT NULL
      AND julianday(v.created_at)<julianday(g.game_date)) AS valid,
    original.result_id AS imported
    FROM sports_accuracy a JOIN sports_games g ON g.id=a.game_id
    LEFT JOIN sports_predictions p ON p.id=a.prediction_id LEFT JOIN sports_prediction_versions v ON v.id=a.prediction_version_id
    LEFT JOIN sports_grade_revisions original ON original.original_accuracy_id=a.id AND original.previous_result_id IS NULL
    WHERE a.game_id=? ORDER BY a.id`,
      )
      .bind(gameId)
      .all<{
        id: string;
        prediction_version_id: string;
        actual_home_score: number;
        actual_away_score: number;
        home_score: number;
        away_score: number;
        status: string;
        handicap: number | null;
        eligible: number;
        valid: number;
        imported: string | null;
      }>()
  ).results;
  const report = { gameId, originalIds: rows.map((row) => row.id), count: rows.length };
  if (!rows.length) return { ...report, status: "empty" };
  if (new Set(rows.map((row) => row.prediction_version_id)).size !== rows.length)
    return { ...report, status: "duplicate" };
  const first = rows[0];
  if (rows.some((row) => row.imported)) {
    return {
      ...report,
      status: rows.every((row) => row.imported && row.imported === first.imported)
        ? "already-imported"
        : "conflict",
    };
  }
  if (
    first.status !== "final" ||
    first.eligible !== rows.length ||
    rows.some(
      (row) =>
        !row.valid ||
        row.handicap === null ||
        row.actual_home_score !== first.home_score ||
        row.actual_away_score !== first.away_score,
    )
  ) {
    return { ...report, status: "conflict" };
  }
  const resultId = `legacy:${gameId}`;
  await db.batch([
    db
      .prepare(
        `INSERT INTO sports_result_revisions(id,game_id,revision,grade_count,home_score,away_score,origin,source,created_at)
      VALUES(?,?,1,?,?,?,'legacy-backfill','sports_accuracy',?)`,
      )
      .bind(resultId, gameId, rows.length, first.home_score, first.away_score, new Date().toISOString()),
    db
      .prepare(
        `INSERT INTO sports_grade_revisions(result_id,prediction_version_id,original_accuracy_id,graded_at,
      win_correct,spread_error,spread_accurate,total_error,total_accurate,brier_score)
      SELECT ?,prediction_version_id,id,settled_at,win_correct,spread_error,spread_accurate,total_error,total_accurate,brier_score
      FROM sports_accuracy WHERE game_id=?`,
      )
      .bind(resultId, gameId),
  ]);
  return { ...report, status: "imported" };
}

export async function resultHistory(db: D1Database, gameId: string, limit?: number) {
  if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1)) throw Error("Invalid grade limit");
  const rows = (
    await db
      .prepare(
        `SELECT r.*,g.prediction_version_id,g.original_accuracy_id,g.previous_result_id,
    g.graded_at,g.win_correct,g.spread_error,g.spread_accurate,g.total_error,g.total_accurate,g.brier_score,
    p.simulation_id,v.prediction_id,v.model_version,v.home_win_probability,${normalizedSpreadSql("v")} AS handicap,v.projected_total,
    e.created_at AS confirmed_at
    FROM sports_result_revisions r JOIN sports_grade_revisions g ON g.result_id=r.id
    JOIN sports_prediction_versions v ON v.id=g.prediction_version_id
    JOIN sports_predictions p ON p.id=v.prediction_id
    LEFT JOIN bemax_command_events e ON e.id=r.confirmation_id
    WHERE r.game_id=? ORDER BY r.revision,g.prediction_version_id LIMIT ?`,
      )
      .bind(gameId, limit === undefined ? -1 : limit + 1)
      .all<{
        id: string;
        revision: number;
        prediction_version_id: string;
        original_accuracy_id: string;
        home_win_probability: number;
        handicap: number | null;
        projected_total: number;
        home_score: number;
        away_score: number;
      }>()
  ).results;
  if (limit !== undefined && rows.length > limit) throw Error("Grade dependency limit exceeded");
  const current = rows.filter((row) => row.revision === rows.at(-1)?.revision);
  return {
    gameId,
    kind: "historical-grades",
    original: rows.filter((row) => row.revision === 1),
    history: rows,
    current,
    corrected: (current[0]?.revision ?? 0) > 1,
  };
}

export function parseHistoryCommand(command: string) {
  const history = /^show sports grades ([\w-]{1,120})$/.exec(command);
  if (history)
    return { toolId: "sports.grades" as const, input: { gameId: history[1] } as Record<string, string> };
  const match =
    /^correct sports result ([\w-]{1,120}) (legacy:[\w-]{1,120}|[\w-]{1,120}) ([\w-]{1,120}) (\d{1,3})-(\d{1,3}) (\S{1,200}) (.{1,400})$/.exec(
      command,
    );
  if (!match || !match[7].trim()) return null;
  const [, gameId, previousId, resultId, home, away, source, reason] = match;
  return {
    toolId: "sports.correct" as const,
    input: { gameId, previousId, resultId, home, away, source, reason },
  };
}

export async function correctionPlan(db: D1Database, input: Record<string, string>) {
  const { current } = await resultHistory(db, input.gameId);
  if (!current.length || current[0].id !== input.previousId || input.previousId === input.resultId)
    throw new Error("Stale or missing result revision");
  const home = Number(input.home),
    away = Number(input.away);
  const grades = current.map((row) => {
    if (row.handicap === null) throw new Error("Unclassifiable spread");
    const metrics = gradePrediction(
      {
        homeWinProbability: row.home_win_probability,
        projectedSpread: row.handicap,
        projectedTotal: row.projected_total,
      },
      home,
      away,
    );
    return { version: row.prediction_version_id, original: row.original_accuracy_id, ...metrics };
  });
  return { ...input, revision: current[0].revision + 1, grades };
}

/** Called only by the isolated BEEMAX adapter after the existing Governor confirmation checks. */
export function correctionWrites(
  db: D1Database,
  input: Record<string, string>,
  plan: Awaited<ReturnType<typeof correctionPlan>>,
  receipt: { proposalId: string; actor: string; confirmationId: string; hash: string; at: string },
) {
  return [
    db
      .prepare(
        `INSERT INTO sports_result_revisions(id,game_id,revision,grade_count,previous_id,home_score,away_score,origin,source,
    created_at,reason,actor_id,proposal_id,confirmation_id,input_hash) VALUES(?,?,?,?,?,?,?,'correction',?,?,?,?,?,?,?)`,
      )
      .bind(
        input.resultId,
        input.gameId,
        plan.revision,
        plan.grades.length,
        input.previousId,
        Number(input.home),
        Number(input.away),
        input.source,
        receipt.at,
        input.reason,
        receipt.actor,
        receipt.proposalId,
        receipt.confirmationId,
        receipt.hash,
      ),
    ...plan.grades.map((g) =>
      db
        .prepare(
          `INSERT INTO sports_grade_revisions(result_id,prediction_version_id,original_accuracy_id,
      previous_result_id,graded_at,win_correct,spread_error,spread_accurate,total_error,total_accurate,brier_score)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
        )
        .bind(
          input.resultId,
          g.version,
          g.original,
          input.previousId,
          receipt.at,
          Number(g.winCorrect),
          g.spreadError,
          Number(g.spreadAccurate),
          g.totalError,
          Number(g.totalAccurate),
          g.brierScore,
        ),
    ),
  ];
}
