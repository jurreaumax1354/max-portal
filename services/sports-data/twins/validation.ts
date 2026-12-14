import { holdout, type Trial } from "../../sports-accuracy/holdout.js";
import { utc, unique } from "../studio/evidence.js";
import type { Source } from "../studio/workspace.js";
import type { Quote } from "../studio/scenarios.js";
import { fingerprint } from "../nfl-comparison.js";
import { blocks } from "./blocks.js";
export const registry = Object.freeze({
  model: "mean-block-v1",
  algorithm: "paired-block-v1",
  owner: "MAX-PREDICT",
  stage: "RESEARCH_ONLY",
  markets: ["straight-up", "home spread", "total"] as const,
});
export function independentGate(report: {
  model: string;
  reviewer: string;
  validationId: string;
  preRegistered: boolean;
  calibrated: boolean;
  sufficient: boolean;
  real: boolean;
}) {
  if (
    !report.reviewer ||
    report.reviewer === registry.owner ||
    report.model !== registry.model ||
    !report.validationId
  )
    throw Error("Independent evaluation required");
  return {
    report,
    eligibleForGovernorReview:
      report.preRegistered &&
      report.calibrated &&
      report.sufficient &&
      report.real,
    approved: false,
  };
}
export async function candidate(s: Source, seed: number, quotes: Quote[] = []) {
  const sim = await blocks(s, seed),
    [a, b] = sim.summaries;
  const snapshots = await Promise.all(
    quotes.map(async (q) => {
      if (
        q.game !== s.game.id ||
        !q.source.startsWith("fixture://") ||
        utc(q.published) > utc(q.observed) ||
        q.observed > s.cutoff ||
        ![q.homeSpread, q.total].every(Number.isFinite)
      )
        throw Error("Unqualified market snapshot");
      return { ...q, id: await fingerprint(q) };
    }),
  );
  const body = {
    registry,
    sport: s.game.sport,
    game: s.game.id,
    asOf: s.cutoff,
    simulation: sim.id,
    evidence: sim.config.source,
    snapshots,
    experiment:
      a && b
        ? {
            homeMargin: a.mean - b.mean,
            total: a.mean + b.mean,
            ranges: [a.range, b.range],
          }
        : null,
    action: "ABSTAIN",
    reason: sim.reason ?? "Unvalidated synthetic model",
    probability: null,
    confidence: null,
    gradeEligible: false,
  };
  return { ...body, id: await fingerprint(body) };
}
export function gradeLine(
  row: Trial,
  q: Quote,
  pick: "home" | "away" | "over" | "under",
) {
  if (
    !row.forecastId ||
    !row.resultId ||
    !q.source.startsWith("fixture://") ||
    q.game !== row.game ||
    utc(q.published) > utc(q.observed) ||
    q.observed > utc(row.issued) ||
    utc(row.inputAsOf) > row.issued ||
    utc(row.trainingEnd) > row.issued ||
    row.issued >= utc(row.start) ||
    row.start >= utc(row.settled) ||
    ![q.total, q.homeSpread].every(Number.isFinite) ||
    ![row.home, row.away].every((score) => Number.isSafeInteger(score) && score >= 0) ||
    (row.p !== null && (!Number.isFinite(row.p) || row.p < 0 || row.p > 1)) ||
    !["home", "away", "over", "under"].includes(pick)
  )
    throw Error("Market leakage");
  if (row.p === null) return "ABSTAIN";
  const delta =
    pick === "home" || pick === "away"
      ? row.home + q.homeSpread - row.away
      : row.home + row.away - q.total;
  return delta === 0
    ? "PUSH"
    : delta * (pick === "home" || pick === "over" ? 1 : -1) > 0
      ? "WIN"
      : "LOSS";
}
export async function walk(s: Source) {
  const { ledger, groups } = await holdout(s.trials, s.split, s.cutoff);
  if (ledger.some((x) => x.sport !== s.game.sport || x.game === s.game.id))
    throw Error("Invalid cohort");
  const folds = unique(ledger.map((x) => x.start))
    .sort()
    .map((start) => {
      const test = ledger.filter((x) => x.start === start),
        before = test.map((x) => x.issued).sort()[0];
      const train = ledger.filter((x) => x.settled < before);
      return {
        start,
        before,
        train: unique(train.map((x) => x.game)),
        test: unique(test.map((x) => x.game)),
        comparisons: test.map((x) => {
          const prior = train
            .filter((y) => y.model === x.model && y.grade)
            .map((y) => y.grade!.brier);
          const loss = x.grade?.brier ?? null;
          return {
            forecast: x.forecastId,
            model: x.model,
            error: x.grade ? x.p! - x.grade.actual : null,
            loss,
            drift:
              loss !== null && prior.length
                ? loss - prior.reduce((a, b) => a + b) / prior.length
                : null,
          };
        }),
      };
    });
  return {
    version: "rolling-origin-audit-v1",
    folds,
    models: groups.map((g) => {
      const losses = ledger
        .filter((x) => x.model === g.model && x.grade)
        .map((x) => x.grade!.brier);
      const loo = losses.map(
        (_, i) =>
          losses.filter((_, j) => i !== j).reduce((a, b) => a + b, 0) /
          (losses.length - 1),
      );
      // Bounded-loss sensitivity, conditional on independent games, not a validation gate.
      const radius = Math.sqrt(Math.log(40) / (2 * Math.max(1, losses.length)));
      return {
        ...g,
        conditionalBrier95:
          g.brier === null
            ? null
            : {
                assumption: "independent game blocks (unverified)",
                bounds: [
                  Math.max(0, g.brier - radius),
                  Math.min(1, g.brier + radius),
                ],
              },
        blockSensitivity:
          loo.length > 1 ? [Math.min(...loo), Math.max(...loo)] : null,
      };
    }),
  };
}
