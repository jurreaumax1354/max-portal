import {
  matchContexts,
  matchingPolicy,
} from "../../../services/sports-data/nfl-context.js";
import {
  replayExposure,
  type DossierView,
} from "../../../services/sports-data/nfl-dossier.js";
import { analyzeGeometry } from "./sports-geometry.js";
import { assessSicm } from "./sports-sicm.js";
import { sha256 } from "./access.js";
import { canonical } from "./sports-pregame.js";
import { measureJson } from "./sports-bytes.js";

// Private fixture orchestration. No consumer-supplied scores or cross-snapshot joins.
export async function buildDossier(db: D1Database, snapshotId: string) {
  const { report, digest: geometryId } = await analyzeGeometry(db, snapshotId);
  const {
    scope,
    game,
    cutoff,
    policy,
    normalization,
    geometryPolicy,
    sources,
  } = report;
  const panels: Omit<Awaited<ReturnType<typeof assessSicm>>, "createdAt">[] =
    [];
  for (const { team } of report.sides) {
    const { createdAt: _, ...panel } = await assessSicm(db, {
      snapshotId,
      scope,
      team,
      version: "nfl-panel-v1",
    });
    panels.push(panel);
  }
  const reference = {
    scope,
    game,
    cutoff,
    snapshotId,
    policy,
    normalization,
    geometryId,
    geometryPolicy,
    matchingPolicy,
    assessments: panels.map(({ id, version, implementation, team }) => ({
      id,
      version,
      implementation,
      team,
    })),
    packets: sources.map((s) => s.id),
  };
  const comparisons = matchContexts(report.sides);
  const scenarios = await Promise.all(
    comparisons.map(async (row) => {
      const run = replayExposure(row, panels);
      return {
        ...run,
        reference,
        fingerprint: await sha256(canonical({ reference, run })),
      };
    }),
  );
  const excluded = [...report.excluded, ...report.rejected];
  const body = {
    ...reference,
    panels,
    sources,
    excluded,
    plays: report.samples.length,
    observations: new Set([
      ...sources.map((s) => s.id),
      ...panels.flatMap((p) =>
        Object.values(p.results).flatMap((r) => r.evidence),
      ),
    ]).size,
    comparisons,
    scenarios,
    partial:
      panels.some((p) => p.ci === null) || scenarios.some((s) => !s.output),
  };
  measureJson("dependencies", body);
  const digest = await sha256(canonical(body));
  const gameCenter = { ...body, digest } satisfies DossierView;
  const prediction = {
    ...reference,
    dossierId: digest,
    scenarioIds: scenarios.map((s) => s.fingerprint),
    decision: "abstain" as const,
  };
  return {
    gameCenter,
    prediction,
    accuracy: {
      dossierId: digest,
      eligible: false,
      reason: "Research abstention; no forecast to grade",
    },
  };
}
