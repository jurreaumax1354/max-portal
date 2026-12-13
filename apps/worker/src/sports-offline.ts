/** Private fixture workflow. No HTTP route, scheduler or hosted table binding. */
import { sha256, staffIdentity } from "./access.js";
import type { Env } from "./types.js";
import { BASELINE_VERSION, simulate } from "../../../services/sports-data/baseline.js";
import { gradePrediction } from "../../../services/sports-accuracy/service.js";

type Evidence = {
  source: string;
  gameId: string;
  capturedAt: string;
  expiresAt: string;
  payload: string;
  sufficient: boolean;
};
type Assessment = {
  id: string;
  gameId: string;
  createdAt: string;
  evidence: Evidence | null;
} & ({ decision: "abstain"; reason: string } | { decision: "fixture-forecast"; seed: number; runs: number });
type Game = { leagueId: string; kickoff: string; homeTeamId: string; awayTeamId: string };
type Snapshot = Pick<Assessment, "id" | "gameId" | "createdAt" | "evidence"> &
  Game & {
    evidenceHash: string;
    origin: "synthetic-fixture";
  };
type Simulation = {
  inputs: {
    assessmentId: string;
    snapshotHash: string;
    leagueId: string;
    seed: number;
    runs: number;
    version: string;
  };
  inputHash: string;
  output: ReturnType<typeof simulate>;
  outputHash: string;
  limitations: string;
};
type RecordEntry = { snapshot: Snapshot; snapshotHash: string } & (
  { decision: "abstain"; reason: string } | { decision: "fixture-forecast"; simulation: Simulation }
);

const hash = (value: unknown) => sha256(JSON.stringify(value));
function time(iso: string) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== iso)
    throw new Error("Expected a canonical UTC timestamp");
  return ms;
}
function validateRun(seed: number, runs: number) {
  if (
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 2147483647 ||
    !Number.isInteger(runs) ||
    runs < 1 ||
    runs > 25000
  ) {
    throw new Error("Invalid simulation configuration");
  }
}
function abstention(input: Assessment, at: number): string | null {
  if (input.decision === "abstain") return input.reason.trim() || "Explicit research abstention";
  if (input.decision !== "fixture-forecast") throw new Error("Explicit decision required");
  const e = input.evidence;
  if (!e) return "Missing evidence";
  if (!e.source?.trim() || !e.payload?.trim() || e.gameId !== input.gameId || !e.capturedAt || !e.expiresAt)
    return "Incomplete or mismatched evidence";
  if (time(e.capturedAt) > at) return "Evidence unavailable at assessment time";
  if (time(e.expiresAt) <= at) return "Stale evidence";
  return e.sufficient === true ? null : "Insufficient evidence";
}

export async function assess(db: D1Database, request: Assessment) {
  // Copy before awaiting D1: callers may reuse their fixture object for the next capture.
  const input = structuredClone(request);
  const game = await db
    .prepare(
      `SELECT league_id AS leagueId, game_date AS kickoff,
    home_team_id AS homeTeamId, away_team_id AS awayTeamId FROM sports_games WHERE id=? AND status='scheduled'`,
    )
    .bind(input.gameId)
    .first<Game>();
  const at = time(input.createdAt);
  if (!game || !input.id.trim() || at >= time(game.kickoff))
    throw new Error("Expected a scheduled pregame assessment");
  const snapshot: Snapshot = {
    ...game,
    id: input.id,
    gameId: input.gameId,
    createdAt: input.createdAt,
    origin: "synthetic-fixture",
    evidence: input.evidence,
    evidenceHash: await hash(input.evidence),
  };
  const snapshotHash = await hash(snapshot);
  const reason = abstention(input, at);
  let entry: RecordEntry;
  if (input.decision === "fixture-forecast" && reason === null) {
    validateRun(input.seed, input.runs);
    const inputs = {
      assessmentId: input.id,
      snapshotHash,
      leagueId: game.leagueId,
      seed: input.seed,
      runs: input.runs,
      version: BASELINE_VERSION,
    };
    const output = simulate(inputs, inputs.runs, inputs.seed);
    entry = {
      snapshot,
      snapshotHash,
      decision: input.decision,
      simulation: {
        inputs,
        inputHash: await hash(inputs),
        output,
        outputHash: await hash(output),
        limitations:
          "Synthetic league baseline; ignores evidence content and team strength. Confidence is uncalibrated.",
      },
    };
  } else {
    entry = { snapshot, snapshotHash, decision: "abstain", reason: reason ?? "No fixture forecast requested" };
  }
  await db
    .prepare("INSERT INTO offline_assessments(id,game_id,record) VALUES(?,?,?)")
    .bind(input.id, input.gameId, JSON.stringify(entry))
    .run();
  return entry;
}

export async function assessments(db: D1Database, gameId: string): Promise<RecordEntry[]> {
  const rows = await db
    .prepare("SELECT record FROM offline_assessments WHERE game_id=? ORDER BY rowid")
    .bind(gameId)
    .all<{ record: string }>();
  return rows.results.map(({ record }) => JSON.parse(record));
}

export async function replay(record: RecordEntry) {
  const entry = structuredClone(record);
  if (entry.decision !== "fixture-forecast") throw new Error("An abstention has no forecast");
  const { inputs, inputHash, output, outputHash } = entry.simulation;
  validateRun(inputs.seed, inputs.runs);
  if (
    inputs.version !== BASELINE_VERSION ||
    inputs.assessmentId !== entry.snapshot.id ||
    inputs.leagueId !== entry.snapshot.leagueId ||
    inputs.snapshotHash !== entry.snapshotHash ||
    (await hash(entry.snapshot)) !== entry.snapshotHash ||
    (await hash(entry.snapshot.evidence)) !== entry.snapshot.evidenceHash ||
    (await hash(inputs)) !== inputHash
  ) {
    throw new Error("Replay provenance mismatch");
  }
  const reproduced = simulate(inputs, inputs.runs, inputs.seed);
  if ((await hash(output)) !== outputHash || (await hash(reproduced)) !== outputHash)
    throw new Error("Replay output mismatch");
  return reproduced;
}

type FinalResult = {
  id: string;
  gameId: string;
  status: "final";
  homeScore: number;
  awayScore: number;
  source: string;
  reportedAt: string;
  acceptedAt: string;
};
type Correction = { previousId: string; reason: string; confirmed: boolean };
type Event = FinalResult & { previousId: string | null; reason: string | null; actor: string; revision: number };
type Grade = ReturnType<typeof gradePrediction> & { assessmentId: string; resultId: string; gradedAt: string };

export async function gradingHistory(db: D1Database, gameId: string) {
  const rows = await db
    .prepare(
      `SELECT r.record, g.grade FROM offline_results r JOIN offline_grades g ON g.result_id=r.id
    WHERE r.game_id=? ORDER BY r.revision,g.assessment_id`,
    )
    .bind(gameId)
    .all<{ record: string; grade: string }>();
  const history = new Map<string, { result: Event; grades: Grade[] }>();
  for (const row of rows.results) {
    const result: Event = JSON.parse(row.record);
    const item = history.get(result.id) ?? { result, grades: [] };
    item.grades.push(JSON.parse(row.grade));
    history.set(result.id, item);
  }
  const events = [...history.values()];
  return { events, current: events.at(-1) ?? null };
}

/** Local authority comes from the Worker identity resolver, never from result fields. */
export async function acceptResult(env: Env, request: Request, result: FinalResult, correction?: Correction) {
  const { id, gameId, status, homeScore, awayScore, source, reportedAt, acceptedAt } = result;
  const change = correction && structuredClone(correction);
  const identity = await staffIdentity(request, env);
  if (identity?.role !== "Governor" || !identity.id.trim()) throw new Error("Governor required");
  if (change && (change.confirmed !== true || !change.reason.trim() || !change.previousId.trim()))
    throw new Error("Confirmed correction and reason required");
  if (
    !id.trim() ||
    !source.trim() ||
    status !== "final" ||
    ![homeScore, awayScore].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    time(reportedAt) > time(acceptedAt)
  )
    throw new Error("Invalid fixture final");
  const { events, current } = await gradingHistory(env.DB, gameId);
  const previousId = change?.previousId ?? null;
  const prior = events.find((item) => item.result.id === id);
  const event: Event = {
    id,
    gameId,
    status,
    homeScore,
    awayScore,
    source,
    reportedAt,
    acceptedAt,
    previousId,
    reason: change?.reason ?? null,
    actor: identity.id,
    revision: prior?.result.revision ?? events.length + 1,
  };
  if (prior) {
    if (JSON.stringify(prior.result) !== JSON.stringify(event)) throw new Error("Conflicting result ID");
    return prior.result;
  }
  if (previousId !== (current?.result.id ?? null))
    throw new Error("Expected the current result as correction target");
  if (
    current &&
    (time(acceptedAt) <= time(current.result.acceptedAt) || time(reportedAt) < time(current.result.reportedAt))
  )
    throw new Error("Out-of-order correction");
  const records = await assessments(env.DB, gameId);
  const grades: Grade[] = [];
  for (const record of records) {
    if (record.decision === "abstain") continue;
    if (time(reportedAt) < time(record.snapshot.kickoff)) throw new Error("Result predates kickoff");
    const output = await replay(record);
    grades.push({
      ...gradePrediction(output, homeScore, awayScore),
      assessmentId: record.snapshot.id,
      resultId: id,
      gradedAt: acceptedAt,
    });
  }
  if (!grades.length) throw new Error("No fixture forecasts to grade");
  // Unique (game, revision) fences concurrent corrections. D1 rolls back the event if any grade fails.
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO offline_results(id,game_id,revision,previous_id,assessment_count,record) VALUES(?,?,?,?,?,?)",
    ).bind(id, gameId, event.revision, previousId, records.length, JSON.stringify(event)),
    ...grades.map((grade) =>
      env.DB.prepare("INSERT INTO offline_grades(result_id,assessment_id,grade) VALUES(?,?,?)").bind(
        id,
        grade.assessmentId,
        JSON.stringify(grade),
      ),
    ),
  ]);
  return event;
}
