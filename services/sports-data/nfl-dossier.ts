import { SimulationEngine } from "../../max-core/simulation/engine.js";
import type { matchContexts } from "./nfl-context.js";
import type { Measurement, Dimension } from "./sicm-research.js";
type Comparison = ReturnType<typeof matchContexts>[number];
export type PanelReview = {
  id: string;
  team: string;
  version: string;
  implementation: string;
  ci: number | null;
  status: string;
  results: Record<
    Dimension,
    Measurement & {
      dimension: string;
      explanation: string;
      limitations: string;
      missing: string[];
      conflicts: string[];
    }
  >;
};
export type DossierView = {
  game: string;
  cutoff: string;
  snapshotId: string;
  policy: string;
  normalization: string;
  geometryId: string;
  geometryPolicy: string;
  matchingPolicy: string;
  scope: "SYNTHETIC_RESEARCH";
  panels: PanelReview[];
  comparisons: Comparison[];
  observations: number;
  plays: number;
  excluded: { id: string; reason: string }[];
  sources: { id: string; fingerprint: string }[];
  scenarios: (ReturnType<typeof replayExposure> & { fingerprint: string })[];
  digest: string;
  partial: boolean;
};

// MAX-SIM paired draws replay empirical frequencies only, never a game result.
export function replayExposure(row: Comparison, panels: PanelReview[]) {
  const dimension =
    row.metric === "explosive"
      ? "CSP"
      : row.metric === "turnover"
        ? "CP"
        : "MG";
  const config = {
    metric: row.metric,
    dimension,
    algorithm: "nfl-exposure-replay-v1",
    seed: 123,
    trials: 1000,
    assumption:
      "Baseline repeats the raw opportunity mix. Alternative gives every shared situation equal weight. Same draw across units.",
    limitation:
      "Event counts only; no causal effects, team scores or calibrated probabilities.",
  };
  const reason =
    !row.matched || !row.aggregate
      ? "No verified common support"
      : panels.some((p) => p.results[dimension].status !== "MEASURED")
        ? `Missing paired ${dimension} evidence`
        : null;
  if (reason || !row.matched || !row.aggregate)
    return { ...config, reason, output: null };
  const engine = new SimulationEngine<number[]>({
    id: config.algorithm,
    version: "1",
    initial: [],
    dependencies: panels.map((p) => p.id),
    confidence: 0,
    step(_, { inputs }) {
      const { seed, trials, rates } = inputs as {
        seed: number;
        trials: number;
        rates: number[];
      };
      let state = seed;
      const counts = rates.map(() => 0);
      for (let i = 0; i < trials; i++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const draw = state / 4294967296;
        rates.forEach((rate, k) => {
          if (draw < rate) counts[k]++;
        });
      }
      return counts;
    },
  });
  const counts = engine.advance({
    ...config,
    rates: [...row.aggregate.rates, ...row.matched.rates],
  });
  if (!engine.verifyReplay().valid) throw Error("Scenario replay mismatch");
  const baseline = counts.slice(0, 4),
    alternative = counts.slice(4);
  return {
    ...config,
    reason: null,
    output: {
      baseline,
      alternative,
      delta: alternative.map((n, i) => n - baseline[i]),
    },
  };
}
