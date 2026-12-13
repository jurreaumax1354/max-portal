import { measureJson } from "./sports-bytes.js";
/** Private, read-only scan of a quiescent synthetic D1 fixture. No history repair. */
import { sha256 } from "./access.js";
import { canonical, inspectEvidence } from "./sports-pregame.js";
import { simulate } from "../../../services/sports-data/baseline.js";

export const tables = [
  "sports_games",
  "sports_predictions",
  "sports_prediction_versions",
  "sports_simulations",
  "sports_pregame_assessments",
  "sports_replay_verifications",
  "sports_accuracy",
  "sports_result_revisions",
  "sports_grade_revisions",
  "sports_accuracy_current",
  "bemax_command_proposals",
  "bemax_command_events",
] as const;
type Row = Record<string, string | number | null>;
export async function inventory(db: D1Database) {
  const sets = await db.batch<Row>(
    tables.map((t) => db.prepare(`SELECT * FROM ${t} ORDER BY 1,2`)),
  );
  return Object.fromEntries(
    tables.map((t, i) => [t, sets[i].results]),
  ) as Record<(typeof tables)[number], Row[]>;
}
const parse = (value: Row[string]) => {
  try {
    return JSON.parse(String(value)) ?? {};
  } catch {
    return {};
  }
};
async function fingerprint(value: Row[string], hash: Row[string]) {
  if (value == null || hash == null) return "MISSING";
  return (await sha256(String(value))) === hash ? "MATCH" : "MISMATCH";
}
async function authorized(r: Row, data: Awaited<ReturnType<typeof inventory>>) {
  const p = data.bemax_command_proposals.find((p) => p.id === r.proposal_id);
  if (
    !p ||
    p.status !== "completed" ||
    p.tool_id !== "sports.correct" ||
    p.actor_id !== r.actor_id ||
    !r.actor_id ||
    !r.reason ||
    !r.source ||
    p.input_hash !== r.input_hash ||
    (await sha256(String(p.input_json))) !== p.input_hash
  )
    return false;
  const input = parse(p.input_json),
    receipt = parse(p.result_json).body;
  const events = data.bemax_command_events.filter(
    (e) =>
      e.proposal_id === p.id &&
      e.actor_id === p.actor_id &&
      e.tool_id === p.tool_id,
  );
  return (
    input.gameId === r.game_id &&
    input.previousId === r.previous_id &&
    input.resultId === r.id &&
    Number(input.home) === r.home_score &&
    Number(input.away) === r.away_score &&
    input.source === r.source &&
    input.reason === r.reason &&
    receipt?.resultId === r.id &&
    receipt.proposalId === p.id &&
    receipt.revision === r.revision &&
    events.some(
      (e) =>
        e.id === r.confirmation_id &&
        e.event_type === "confirmed" &&
        parse(e.details_json).snapshot === p.snapshot_json,
    ) &&
    events.some(
      (e) => e.event_type === "completed" && e.details_json === p.result_json,
    )
  );
}
const metrics = [
  "win_correct",
  "spread_error",
  "spread_accurate",
  "total_error",
  "total_accurate",
  "brier_score",
];
const sameGrade = (a: Row, b: Row) => metrics.every((k) => a[k] === b[k]);
export async function reconcileSports(db: D1Database, signal?: AbortSignal) {
  return reconcileInventory(db, await inventory(db), signal);
}
export async function reconcileInventory(
  db: D1Database,
  data: Awaited<ReturnType<typeof inventory>>,
  signal?: AbortSignal,
  select?: (row: {version?: Row; assessment?: Row; orphan?: Row}) => boolean,
) {
  const executionId = crypto.randomUUID(),
    examinedAt = new Date().toISOString();

  const {
    sports_prediction_versions: versions,
    sports_pregame_assessments: assessments,
    sports_grade_revisions: grades,
    sports_result_revisions: results,
  } = data;
  const rows: { version?: Row; assessment?: Row; orphan?: Row }[] =
    versions.map((version) => ({
      version,
      assessment: assessments.find(
        (a) => a.prediction_version_id === version.id,
      ),
    }));
  for (const assessment of assessments)
    if (!rows.some((row) => row.assessment === assessment))
      rows.push({ assessment });
  for (const orphan of grades)
    if (!versions.some((v) => v.id === orphan.prediction_version_id))
      rows.push({ orphan });
  for (const p of data.sports_predictions)
    if (!versions.some((v) => v.prediction_id === p.id))
      rows.push({ orphan: { ...p, prediction_id: p.id } });
  for (const orphan of data.sports_accuracy)
    if (!versions.some((v) => v.id === orphan.prediction_version_id))
      rows.push({ orphan });
  for (const orphan of results)
    if (!versions.some((v) => v.game_id === orphan.game_id))
      rows.push({ orphan });
  for (const orphan of data.sports_replay_verifications)
    if (!assessments.some((a) => a.id === orphan.assessment_id))
      rows.push({ orphan: { ...orphan, id: orphan.assessment_id } });
  const records = [];
  for (const { version: v, assessment: a, orphan } of select ? rows.filter(select) : rows) {
    signal?.throwIfAborted();
    const id = String(
      v?.id ??
        a?.id ??
        orphan?.id ??
        `${orphan?.result_id}/${orphan?.prediction_version_id}`,
    );
    const gameId = v?.game_id ?? a?.game_id ?? orphan?.game_id ?? null;
    const prediction =
      v && data.sports_predictions.find((p) => p.id === v.prediction_id);
    const missing: string[] = [],
      conflicts: string[] = [],
      invalid: string[] = [],
      incomplete: string[] = [];
    const abstention = a?.decision === "abstain";
    const legacy = !!prediction && !a && prediction.simulation_id === null;
    if (!data.sports_games.some((g) => g.id === gameId)) missing.push("game");
    if (orphan || (!v && !abstention)) missing.push("prediction version");
    if (v && !prediction) missing.push("prediction");
    if (v && versions.filter((other) => other.id === v.id).length !== 1)
      conflicts.push("duplicate version identity");
    if (
      prediction &&
      (prediction.game_id !== gameId ||
        prediction.version_number !== v?.version_number)
    )
      conflicts.push("prediction identity");
    if (!a && !legacy) missing.push("evidence assessment");
    if (
      a &&
      (a.game_id !== gameId ||
        (abstention && v) ||
        assessments.filter((other) => other.id === a.id).length !== 1)
    )
      conflicts.push("assessment identity");
    const simulationId = prediction?.simulation_id ?? null;
    const simulation = data.sports_simulations.find(
      (s) => s.id === simulationId,
    );
    if (simulationId && !simulation) missing.push("simulation");
    if (simulation && simulation.game_id !== gameId)
      conflicts.push("simulation game");
    const evidence = a
      ? await fingerprint(a.snapshot, a.snapshot_hash)
      : "ABSENT";
    const input =
      a && !abstention
        ? await fingerprint(a.input_json, a.input_hash)
        : "ABSENT";
    const output =
      a && !abstention
        ? await fingerprint(a.output_json, a.output_hash)
        : "ABSENT";
    for (const [name, status] of Object.entries({ evidence, input, output })) {
      if (status === "MISSING") missing.push(name);
      if (status === "MISMATCH") invalid.push(name);
    }
    const receipt =
      a &&
      data.sports_replay_verifications.find((x) => x.assessment_id === a.id);
    let derivedHash: string | null = null;
    let findings: string[] = [];
    if (a) {
      const snapshot = parse(a.snapshot);
      if (snapshot.game?.id !== gameId || snapshot.id !== a.id)
        conflicts.push("snapshot identity");
      if (!abstention) {
        const config = parse(a.input_json);
        if (config.seed == null || config.runs == null || !config.version)
          missing.push("simulation inputs");
        if (!a.simulation_id) missing.push("simulation identity");
        if (
          a.simulation_id !== simulationId ||
          (a.input_json &&
            (config.predictionVersionId !== v?.id ||
              config.predictionId !== prediction?.id ||
              config.gameId !== gameId ||
              config.simulationId !== simulationId))
        )
          conflicts.push("simulation linkage");
        if (!receipt) incomplete.push("verification receipt");
        else if (
          receipt.status !== "verified" ||
          receipt.computed_hash !== a.output_hash
        )
          invalid.push("verification receipt");
      }
      if (!missing.length && !conflicts.length && !invalid.length) {
        try {
          const trace = await inspectEvidence(db, String(a.id), select ? 256 : undefined);
          findings = trace.snapshot.failures;
          if (trace.simulation) {
            const { leagueId, runs, seed } = trace.simulation.input;
            const computed = await sha256(
              JSON.stringify(simulate({ leagueId }, runs, seed)),
            );
            if (computed !== a.output_hash) invalid.push("replay output");
            else if (!receipt) derivedHash = computed;
          }
        } catch (error) {
          if (
            !(error instanceof Error) ||
            !/mismatch|unsupported|incomplete grade|invalid assessment|missing simulation/i.test(
              error.message,
            )
          )
            throw error;
          if (/fingerprint|observation|output/i.test(error.message))
            invalid.push(error.message);
          else if (/unsupported/i.test(error.message))
            incomplete.push(error.message);
          else conflicts.push(error.message);
        }
      }
    }
    const priorIssues = missing.length + conflicts.length;
    const gradeIdentityValid =
      !!v &&
      !!prediction &&
      prediction.game_id === gameId &&
      prediction.version_number === v.version_number &&
      data.sports_games.some((g) => g.id === gameId);
    const chain = v
      ? results
          .filter((r) => r.game_id === gameId)
          .sort((a, b) => Number(a.revision) - Number(b.revision))
      : [];
    const history = v
      ? grades.filter((g) => g.prediction_version_id === v.id)
      : [];
    const original =
      v && data.sports_accuracy.find((g) => g.prediction_version_id === v.id);
    const projection = v
      ? data.sports_accuracy_current.filter(
          (g) => g.prediction_version_id === v.id,
        )
      : [];
    const revisions = [];
    let auth = true;
    if (v) {
      if (!chain.length) {
        if (history.length || original) missing.push("result revision");
        else incomplete.push("unsettled");
      }
      if (chain.length && !original) missing.push("original accuracy");
      if (
        original &&
        (original.game_id !== gameId ||
          original.prediction_id !== v.prediction_id)
      )
        conflicts.push("original accuracy identity");
      for (const g of history) {
        const r = results.find((r) => r.id === g.result_id);
        if (!r) missing.push(`orphan grade ${g.result_id}`);
        else if (r.game_id !== gameId) conflicts.push("grade game");
      }
      for (const [i, r] of chain.entries()) {
        const previous = chain[i - 1]?.id ?? null;
        if (r.revision !== i + 1 || r.previous_id !== previous)
          conflicts.push(`result predecessor ${r.id}`);
        if (
          r.previous_id &&
          !results.some((parent) => parent.id === r.previous_id)
        )
          missing.push(`result ${r.previous_id}`);
        if (
          (i > 0 || r.origin === "correction") &&
          !(await authorized(r, data))
        )
          auth = false;
        if (r.grade_count !== grades.filter((g) => g.result_id === r.id).length)
          conflicts.push(`grade count ${r.id}`);
        const matches = history.filter((g) => g.result_id === r.id);
        const grade = matches[0];
        if (!grade) missing.push(`grade ${r.id}`);
        else if (
          matches.length > 1 ||
          grade.previous_result_id !== previous ||
          grade.original_accuracy_id !== original?.id ||
          (!i && original && !sameGrade(grade, original))
        )
          conflicts.push(`grade lineage ${r.id}`);
        if (grade)
          revisions.push({
            resultId: r.id,
            previous,
            revision: r.revision,
            winCorrect: grade.win_correct,
            gradedAt: grade.graded_at,
            proposalId: r.proposal_id,
          });
      }
    }
    const tip = chain.at(-1),
      current = projection[0],
      grade = history.find((g) => g.result_id === tip?.id);
    const projected = !!(
      tip &&
      grade &&
      current &&
      projection.length === 1 &&
      current.result_id === tip.id &&
      current.game_id === gameId &&
      current.prediction_id === v?.prediction_id &&
      current.actual_home_score === tip.home_score &&
      current.actual_away_score === tip.away_score &&
      sameGrade(current, grade)
    );
    if ((tip || projection.length) && !projected)
      conflicts.push("current projection");
    if (!auth) missing.push("correction authorization");
    const status = conflicts.length
      ? "IDENTITY_CONFLICT"
      : invalid.length
        ? "FINGERPRINT_MISMATCH"
        : missing.length
          ? "MISSING_REFERENCE"
          : abstention
            ? "ABSTENTION"
            : legacy
              ? "LEGACY_NO_EVIDENCE"
              : incomplete.length
                ? "INCOMPLETE"
                : "COMPLETE";
    const recovery =
      derivedHash && status === "INCOMPLETE" && incomplete.length === 1
        ? "DERIVED_METADATA_ONLY"
        : status === "COMPLETE" || status === "ABSTENTION"
          ? "NOT_NEEDED"
          : "RECOVERY_BLOCKED";
    records.push({
      id,
      gameId,
      predictionId: v?.prediction_id ?? orphan?.prediction_id ?? null,
      version: v?.version_number ?? null,
      assessmentId: a?.id ?? null,
      simulationId,
      evidenceReferences:
        a &&
        evidence === "MATCH" &&
        !conflicts.length &&
        Array.isArray(parse(a.snapshot).observations)
          ? parse(a.snapshot).observations.map(
              (item: { fingerprint?: string }) => item?.fingerprint ?? null,
            )
          : [],
      replayStatus: receipt?.status ?? null,
      resultRevisionIds: chain.map((r) => r.id),
      status,
      evidence,
      input,
      output,
      abstention,
      findings,
      missing,
      conflicts,
      invalid,
      incomplete,
      revisions,
      corrected: chain.length > 1,
      authorization: auth ? "OK" : "INCOMPLETE",
      acceptedGrade:
        projected &&
        gradeIdentityValid &&
        auth &&
        missing.length + conflicts.length === priorIssues &&
        versions.filter((x) => x.id === id).length === 1,
      projection: projected
        ? "CURRENT"
        : tip || projection.length
          ? "CONFLICT"
          : "NONE",
      recovery,
      derivedHash: recovery === "DERIVED_METADATA_ONLY" ? derivedHash : null,
    });
  }
  signal?.throwIfAborted();
  const accepted = records.filter((r) => r.acceptedGrade);
  const wins = accepted.filter(
    (r) => r.revisions.at(-1)?.winCorrect === 1,
  ).length;
  const counts = {
    total: records.length,
    complete: records.filter((r) => r.status === "COMPLETE").length,
    legacy: records.filter((r) => r.status === "LEGACY_NO_EVIDENCE").length,
    abstentions: records.filter((r) => r.abstention).length,
    incomplete: records.filter((r) => r.status === "INCOMPLETE").length,
    missing: records.filter((r) => r.missing.length).length,
    conflicts: records.filter((r) => r.conflicts.length).length,
    fingerprints: records.filter((r) => r.invalid.length).length,
    corrected: records.filter((r) => r.corrected).length,
    eligible: records.filter((r) => r.recovery === "DERIVED_METADATA_ONLY")
      .length,
    blocked: records.filter((r) => r.recovery === "RECOVERY_BLOCKED").length,
  };
  if (select) measureJson("page", records);
  const summary = {
    kind: "synthetic-reconciliation",
    counts: { ...counts, review: counts.blocked },
    accuracy: {
      sampleSize: accepted.length,
      wins,
      winRate: accepted.length ? wins / accepted.length : null,
    },
    records,
  };
  return {
    ...summary,
    executionId,
    examinedAt,
    digest: await sha256(canonical(summary)),
  };
}
