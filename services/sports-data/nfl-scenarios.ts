import { SimulationEngine } from "../../max-core/simulation/engine.js";
import type { matchGeometry } from "./nfl-matched.js";
import type { Dimension, Measurement } from "./sicm-research.js";

export type PanelReview = {
  id: string;
  team: string;
  version: string;
  specHash: string;
  status: string;
  ci: number | null;
  results: Record<
    Dimension,
    Measurement & {
      explanation: string;
      limitations: string;
      missing: string[];
      conflicts: string[];
      rejected: { id: string; reason: string }[];
    }
  >;
};
type Comparison = ReturnType<typeof matchGeometry>[number];
export const algorithm = "nfl-paired-replay-v1";
const channels = { pressure: "MG", explosive: "CSP", turnover: "CP" } as const;
type Channel = keyof typeof channels;
// One shared draw per trial for paired comparisons. The two unit counts
// describe separate profiles and must never be added or treated as a joint event.
function replay(rates: number[], seed: number, trials: number) {
  const engine = new SimulationEngine<number[]>({
    id: "max-sim-nfl-research",
    version: algorithm,
    initial: [],
    dependencies: [],
    confidence: 0,
    step(_, ctx) {
      const input = ctx.inputs as {
        seed: number;
        trials: number;
        rates: number[];
      };
      let state = input.seed;
      const counts = input.rates.map(() => 0);
      for (let i = 0; i < input.trials; i++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const draw = state / 4294967296;
        input.rates.forEach((rate, j) => {
          if (draw < rate) counts[j]++;
        });
      }
      return counts;
    },
  });
  const events = engine.advance({ rates, seed, trials });
  if (!engine.verifyReplay().valid) throw Error("Scenario replay mismatch");
  return events;
}
export function scenarios(
  rows: Comparison[],
  teams: PanelReview[],
  seed: number,
  trials: number,
) {
  if (
    !Number.isInteger(seed) ||
    seed < 1 ||
    seed > 2147483647 ||
    !Number.isInteger(trials) ||
    trials < 1 ||
    trials > 10000
  )
    throw RangeError("Invalid scenario configuration");
  const baseline = [];
  const stresses = [];
  for (const metric of Object.keys(channels) as Channel[]) {
    const dimension = channels[metric];
    const row = rows.find((r) => r.metric === metric)!;
    const reason =
      row.reason ??
      (teams.some((t) => t.results[dimension].status !== "MEASURED")
        ? `Missing paired ${dimension} measurements`
        : null);
    const v = row.matched?.values;
    if (reason || !v) {
      stresses.push({
        name: metric,
        assumption: `Replay higher aligned ${metric} exposure`,
        reason: reason ?? "Unavailable",
        outputs: [],
      });
      continue;
    }
    const rates = [(v[0] + v[2]) / 2, (v[1] + v[3]) / 2];
    const events = replay(rates, seed, trials);
    baseline.push({ metric, dimension, rates, events, delta: [0, 0] });
    const offset = row.matched!.aligned === 1 ? 0 : 2;
    const stress = v.slice(offset, offset + 2);
    const counts = row.beneficiary ? replay(stress, seed, trials) : null;
    stresses.push({
      name: metric,
      assumption: `Use the higher aligned ${metric} pair instead of the two-direction means.`,
      reason: counts ? null : "No aligned matched advantage",
      outputs: counts
        ? [
            {
              metric,
              dimension,
              rates: stress,
              events: counts,
              delta: counts.map((n, i) => n - events[i]),
            },
          ]
        : [],
    });
  }
  return [
    {
      name: "baseline",
      assumption:
        "Weight both directions equally within each supported measure.",
      reason: baseline.length ? null : "No supported measures",
      outputs: baseline,
    },
    ...stresses,
    {
      name: "insufficient",
      assumption: "Withhold play opportunities as a negative control.",
      reason: "No common support by design",
      outputs: [],
    },
  ];
}
