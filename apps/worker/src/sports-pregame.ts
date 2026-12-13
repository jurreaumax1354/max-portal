import { measureJson } from "./sports-bytes.js";
/** Isolated synthetic fixture adapter. No production caller, feed, or scheduler. */
import { sha256 } from "./access.js";
import type { Env } from "./types.js";
import { sportsApi } from "./routes/sports.js";
import {
  BASELINE_VERSION,
  simulate,
} from "../../../services/sports-data/baseline.js";
import { resultHistory } from "../../../services/sports-accuracy/history.js";

type Observation = {
  gameId: string;
  source?: string;
  reference?: string;
  observedAt?: string;
  retrievedAt?: string;
  expiresAt?: string;
  payload?: unknown;
  complete?: boolean;
  sufficient?: boolean;
  unavailable?: boolean;
};
type Assessment = {
  id: string;
  gameId: string;
  observations: Observation[];
} & (
  | { decision: "abstain"; reason: string }
  | { decision: "fixture-forecast"; seed: number }
);
type Game = {
  id: string;
  leagueId: string;
  season: number;
  home: string;
  away: string;
  kickoff: string;
};
type Run = Parameters<NonNullable<Parameters<typeof sportsApi>[2]>>[0];

// Sorted object keys, ordered arrays, JSON primitives only. Never normalize away missing values.
export function canonical(value: unknown): string {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "string" ||
    (typeof value === "number" && Number.isFinite(value))
  )
    return JSON.stringify(value);
  if (Array.isArray(value))
    return "[" + Array.from(value, canonical).join(",") + "]";
  if (
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const obj = value as Record<string, unknown>;
    return (
      "{" +
      Object.keys(obj)
        .sort()
        .map((key) => JSON.stringify(key) + ":" + canonical(obj[key]))
        .join(",") +
      "}"
    );
  }
  throw Error("Expected JSON evidence");
}
function findings(o: Observation, at: string) {
  const issues: string[] = [];
  if (o.unavailable) issues.push("unavailable");
  if (o.payload == null || (typeof o.payload === "string" && !o.payload.trim()))
    issues.push("missing");
  if (
    !o.source?.trim() ||
    !o.reference?.trim() ||
    !o.observedAt ||
    !o.retrievedAt ||
    !o.expiresAt ||
    o.complete !== true
  )
    issues.push("incomplete");
  if (o.sufficient !== true) issues.push("insufficient");
  const times = [o.observedAt, o.retrievedAt, o.expiresAt];
  if (
    times.some(
      (t) =>
        t !== undefined &&
        (!Number.isFinite(Date.parse(t)) || new Date(t).toISOString() !== t),
    ) ||
    (o.observedAt && o.retrievedAt && o.observedAt > o.retrievedAt) ||
    (o.observedAt && o.expiresAt && o.observedAt >= o.expiresAt)
  )
    issues.push("invalid");
  if (o.retrievedAt && o.retrievedAt > at) issues.push("unavailable");
  if (o.expiresAt && o.expiresAt <= at) issues.push("stale");
  return [...new Set(issues)];
}
async function snapshot(input: Assessment, game: Game, createdAt: string) {
  const observations = await Promise.all(
    input.observations.map(async (observation) => {
      if (observation.gameId !== game.id) throw Error("Evidence game mismatch");
      return {
        observation,
        fingerprint: await sha256(canonical(observation)),
        findings: findings(observation, createdAt),
      };
    }),
  );
  const failures = observations.length
    ? [...new Set(observations.flatMap((o) => o.findings))]
    : ["missing"];
  const reason =
    input.decision === "abstain"
      ? input.reason.trim() || "Explicit research abstention"
      : failures.join(", ") || null;
  return {
    schema: "pregame-v1",
    assessmentVersion: "offline-evidence-v1",
    requestedDecision: input.decision,
    origin: "synthetic-fixture",
    id: input.id,
    game,
    createdAt,
    observations,
    failures,
    reason,
    decision: reason ? "abstain" : "fixture-forecast",
  };
}
type Snapshot = Awaited<ReturnType<typeof snapshot>>;
function inputs(s: Snapshot, snapshotHash: string, run: Omit<Run, "output">) {
  return {
    schema: "simulation-v1",
    algorithm: "neutral-baseline",
    version: BASELINE_VERSION,
    assessmentId: s.id,
    snapshotHash,
    gameId: s.game.id,
    leagueId: s.game.leagueId,
    predictionId: run.id,
    predictionVersionId: `pred_version_${run.id}`,
    versionNumber: run.versionNumber,
    simulationId: run.simulationId,
    modelVersion: run.modelVersion,
    createdAt: run.createdAt,
    seed: run.seed,
    runs: run.runs,
  };
}
async function insert(db: D1Database, s: Snapshot, run?: Run) {
  measureJson("snapshot", s);
  const json = canonical(s),
    hash = await sha256(json);
  const input = run ? inputs(s, hash, run) : null;
  const serialized = input ? canonical(input) : null;
  // v1 outputs use the fixed simulator field order, preserving the WP003 reference digest.
  const output = run ? JSON.stringify(run.output) : null;
  return db
    .prepare(
      `INSERT INTO sports_pregame_assessments(id,game_id,created_at,decision,snapshot,snapshot_hash,
 prediction_version_id,simulation_id,input_json,input_hash,output_json,output_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(
      s.id,
      s.game.id,
      s.createdAt,
      s.decision,
      json,
      hash,
      input?.predictionVersionId ?? null,
      run?.simulationId ?? null,
      serialized,
      serialized ? await sha256(serialized) : null,
      output,
      output ? await sha256(output) : null,
    );
}
export async function capturePregame(env: Env, request: Assessment) {
  measureJson("snapshot", request);
  for (const o of request.observations) if (o.payload !== undefined) measureJson("evidence", o.payload);
  const input = structuredClone(request);
  if (
    !/^[\w-]{1,120}$/.test(input.id) ||
    !["abstain", "fixture-forecast"].includes(input.decision)
  )
    throw Error("Invalid assessment");
  const game = await env.DB.prepare(
    `SELECT id,league_id AS leagueId,season,home_team_id AS home,away_team_id AS away,game_date AS kickoff
 FROM sports_games WHERE id=? AND status='scheduled'`,
  )
    .bind(input.gameId)
    .first<Game>();
  if (!game || !(Date.parse(game.kickoff) > Date.now()))
    throw Error("Scheduled pregame fixture required");
  const s = await snapshot(input, game, new Date().toISOString());
  if (s.reason) {
    await (await insert(env.DB, s)).run();
    return s.decision;
  }
  if (input.decision !== "fixture-forecast" || !Number.isInteger(input.seed))
    throw Error("Explicit seed required");
  const response = await sportsApi(
    new Request("https://portal.test/api/sports/predict", {
      method: "POST",
      body: JSON.stringify({ gameId: game.id, seed: input.seed }),
    }),
    env,
    async (run) => {
      const frozen = await snapshot(input, game, run.createdAt);
      if (frozen.reason) throw Error("Evidence expired during capture");
      return insert(env.DB, frozen, run);
    },
  );
  if (response?.status !== 201) throw Error("Prediction rejected");
  return s.decision;
}
type Stored = {
  id: string;
  game_id: string;
  created_at: string;
  decision: string;
  snapshot: string;
  snapshot_hash: string;
  prediction_version_id: string | null;
  simulation_id: string | null;
  input_json: string | null;
  input_hash: string | null;
  output_json: string | null;
  output_hash: string | null;
};
class IntegrityError extends Error {}
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new IntegrityError(message);
}
async function load(db: D1Database, id: string) {
  const row = await db
    .prepare("SELECT * FROM sports_pregame_assessments WHERE id=?")
    .bind(id)
    .first<Stored>();
  if (!row) throw Error("Unknown assessment");
  return row;
}
async function verify(db: D1Database, r: Stored) {
  check(
    (await sha256(r.snapshot)) === r.snapshot_hash,
    "Evidence fingerprint mismatch",
  );
  const s: Snapshot = JSON.parse(r.snapshot);
  check(
    s.schema === "pregame-v1" &&
      s.id === r.id &&
      s.game.id === r.game_id &&
      s.createdAt === r.created_at &&
      s.decision === r.decision &&
      canonical(s) === r.snapshot,
    "Snapshot mismatch",
  );
  for (const item of s.observations)
    check(
      item.observation.gameId === r.game_id &&
        (await sha256(canonical(item.observation))) === item.fingerprint,
      "Observation mismatch",
    );
  if (s.decision === "abstain") return { snapshot: s, simulation: null };
  check(
    s.observations.length &&
      !s.reason &&
      !s.failures.length &&
      s.observations.every((o) => !findings(o.observation, s.createdAt).length),
    "Invalid assessment",
  );
  check(r.input_json && r.output_json, "Incomplete simulation");
  const input: ReturnType<typeof inputs> = JSON.parse(r.input_json);
  check(
    input.version === BASELINE_VERSION && input.schema === "simulation-v1",
    "Unsupported algorithm or schema",
  );
  check(
    (await sha256(r.input_json)) === r.input_hash,
    "Input fingerprint mismatch",
  );
  check(
    (await sha256(r.output_json)) === r.output_hash,
    "Output fingerprint mismatch",
  );
  const original = await db
    .prepare(
      `SELECT p.id,p.model_version AS modelVersion,v.version_number AS versionNumber,
 s.id AS simulationId,s.seed,s.runs,s.created_at AS createdAt,s.home_win_probability AS homeWinProbability,
 s.away_win_probability AS awayWinProbability,s.projected_home_score AS projectedHomeScore,s.projected_away_score AS projectedAwayScore,
 s.projected_spread AS projectedSpread,s.projected_total AS projectedTotal,s.score_variance AS scoreVariance,s.confidence,s.algorithm_version AS algorithmVersion
 FROM sports_prediction_versions v JOIN sports_predictions p ON p.id=v.prediction_id JOIN sports_simulations s ON s.id=p.simulation_id
 WHERE v.id=? AND s.id=? AND v.game_id=? AND p.game_id=v.game_id AND s.game_id=v.game_id AND v.created_at=s.created_at AND s.created_at=?
 AND v.home_win_probability=s.home_win_probability AND v.away_win_probability=s.away_win_probability AND v.projected_spread=s.projected_spread
 AND v.projected_total=s.projected_total AND v.projected_home_score=s.projected_home_score AND v.projected_away_score=s.projected_away_score AND v.confidence=s.confidence`,
    )
    .bind(r.prediction_version_id, r.simulation_id, r.game_id, r.created_at)
    .first<Omit<Run, "output"> & Run["output"]>();
  check(
    original &&
      original.algorithmVersion === BASELINE_VERSION &&
      canonical(inputs(s, r.snapshot_hash, original)) === r.input_json &&
      input.predictionVersionId === r.prediction_version_id,
    "Prediction or simulation mismatch",
  );
  // Reconstruct the exact WP003 wire order from the immutable D1 simulation, not the supplied keys.
  const {
    homeWinProbability,
    awayWinProbability,
    projectedHomeScore,
    projectedAwayScore,
    projectedSpread,
    projectedTotal,
    scoreVariance,
    confidence,
    algorithmVersion,
  } = original;
  const output: Run["output"] = {
    homeWinProbability,
    awayWinProbability,
    projectedHomeScore,
    projectedAwayScore,
    projectedSpread,
    projectedTotal,
    scoreVariance,
    confidence,
    algorithmVersion,
  };
  check(JSON.stringify(output) === r.output_json, "Original output mismatch");
  return {
    snapshot: s,
    simulation: {
      input,
      inputHash: r.input_hash,
      output,
      outputHash: r.output_hash,
    },
  };
}
type Receipt = {
  assessment_id: string;
  status: "verified" | "failed";
  checked_at: string;
  computed_hash: string | null;
  failure: string | null;
};
const receipt = (db: D1Database, id: string) =>
  db
    .prepare("SELECT * FROM sports_replay_verifications WHERE assessment_id=?")
    .bind(id)
    .first<Receipt>();
export async function replayPregame(db: D1Database, id: string) {
  const row = await load(db, id);
  if (row.decision === "abstain") throw Error("Cannot replay abstention");
  let failure: string | null = null,
    computed: string | null = null;
  try {
    const { simulation } = await verify(db, row);
    check(simulation, "Missing simulation");
    const { input } = simulation;
    computed = await sha256(
      JSON.stringify(
        simulate({ leagueId: input.leagueId }, input.runs, input.seed),
      ),
    );
    check(computed === row.output_hash, "Replay output mismatch");
  } catch (error) {
    if (!(error instanceof IntegrityError)) throw error;
    failure = error.message;
  }
  // Revalidate even when a prior receipt exists: corruption must never return a cached success.
  const prior = await receipt(db, id);
  if (prior) {
    check(
      prior.failure === failure && prior.computed_hash === computed,
      "Replay no longer matches receipt",
    );
    return prior;
  }
  await db
    .prepare(
      `INSERT INTO sports_replay_verifications(assessment_id,status,checked_at,computed_hash,failure)
 SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM sports_replay_verifications WHERE assessment_id=?)`,
    )
    .bind(
      id,
      failure ? "failed" : "verified",
      new Date().toISOString(),
      computed,
      failure,
      id,
    )
    .run();
  return (await receipt(db, id))!;
}
export async function inspectEvidence(db: D1Database, id: string, historyLimit?: number) {
  const row = await load(db, id);
  const record = await verify(db, row);
  const replay = await receipt(db, id);
  const grades = row.prediction_version_id
    ? (await resultHistory(db, row.game_id, historyLimit)).history.filter(
        (g) => g.prediction_version_id === row.prediction_version_id,
      )
    : [];
  const tip = row.prediction_version_id
    ? await db
        .prepare("SELECT revision FROM sports_current_results WHERE game_id=?")
        .bind(row.game_id)
        .first<number>("revision")
    : null;
  check(
    !grades.length ||
      (grades.length === tip && grades.every((g, i) => g.revision === i + 1)),
    "Incomplete grade lineage",
  );
  const complete =
    !!record.simulation &&
    replay?.status === "verified" &&
    replay.computed_hash === row.output_hash &&
    grades.length > 0;
  return {
    kind: "synthetic-research",
    limitations:
      "Neutral baseline; evidence is provenance, not a simulation feature.",
    ...record,
    snapshotHash: row.snapshot_hash,
    replay,
    grades,
    complete,
  };
}
