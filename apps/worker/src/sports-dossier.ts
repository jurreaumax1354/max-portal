import {
  matchGeometry,
  matchingPolicy,
} from "../../../services/sports-data/nfl-matched.js";
import {
  scenarios,
  algorithm,
} from "../../../services/sports-data/nfl-scenarios.js";
import type { ResearchVersion } from "../../../services/sports-data/sicm-research.js";
import { sha256 } from "./access.js";
import { canonical } from "./sports-pregame.js";
import { measureJson } from "./sports-bytes.js";
import { readMatchup } from "./sports-matchup.js";
import { assessSicm } from "./sports-sicm.js";
import { analyzeGeometry } from "./sports-geometry.js";

/** Offline only. Every consumer starts at one verified immutable snapshot. */
export async function buildDossier(
  db: D1Database,
  snapshotId: string,
  {
    version,
    seed,
    trials,
  }: { version: ResearchVersion; seed: number; trials: number },
) {
  const snapshot = await readMatchup(db, snapshotId);
  const { homeTeamId: home, awayTeamId: away } = snapshot.schedule;
  const geometry = await analyzeGeometry(db, snapshotId);
  const teams = [];
  for (const team of [home, away]) {
    const { id, results, status, ci, specHash, implementation } =
      await assessSicm(db, {
        snapshotId,
        team,
        version,
        scope: "SYNTHETIC_RESEARCH",
      });
    teams.push({
      id,
      team,
      version,
      specHash,
      implementation,
      results,
      status,
      ci,
    });
  }
  const comparisons = matchGeometry(geometry.report.sides);
  const { assessmentId: _singleAssessment, ...reference } = geometry.simulation;
  const sources = {
    ...reference,
    matchingPolicy,
    assessments: teams.map(
      ({ id, team, version, specHash, implementation }) => ({
        id,
        team,
        version,
        specHash,
        implementation,
      }),
    ),
  };
  const runs = [];
  for (const scenario of scenarios(comparisons, teams, seed, trials)) {
    const run = {
      ...scenario,
      sources,
      algorithm,
      seed,
      trials,
      executedTrials: scenario.outputs.length ? trials : 0,
      limitation:
        "Synthetic event counts per unit only. No causal effect, game score or probability forecast.",
    };
    runs.push({ ...run, fingerprint: await sha256(canonical(run)) });
  }
  const beneficiaries = new Set(
    comparisons.flatMap((c) => (c.beneficiary ? [c.beneficiary] : [])),
  );
  const interpretation =
    beneficiaries.size > 1
      ? "Structural conflict: different measures favor opposing teams."
      : beneficiaries.size
        ? "Aligned measures favor one team; other measures may be unresolved."
        : "No aligned matched advantage.";
  const observed = {
    scheduleId: snapshot.scheduleId,
    schedule: snapshot.schedule,
    included: snapshot.included.map(
      ({ id, fingerprint, source: { value, ...metadata } }) => ({
        id,
        fingerprint,
        ...metadata,
      }),
    ),
    excluded: snapshot.excluded,
    rejected: geometry.report.rejected,
  };
  const report = {
    version: "nfl-dossier-v1",
    scope: geometry.report.scope,
    observed,
    teams,
    geometry: geometry.gameCenter,
    matchingPolicy,
    comparisons,
    interpretation,
    runs,
  };
  measureJson("dependencies", report);
  const dossierId = await sha256(canonical(report));
  const prediction = {
    ...sources,
    dossierId,
    scenarioIds: runs.map((r) => r.fingerprint),
    decision: geometry.prediction.decision,
    forecast: null,
    modelEligible: false as const,
  };
  const accuracy = {
    game: snapshot.game,
    dossierId,
    decision: prediction.decision,
    gradeEligible: false as const,
    predictionVersionId: null,
    reason: "Research abstention: no prediction version to grade.",
  };
  return { ...report, dossierId, prediction, accuracy };
}
