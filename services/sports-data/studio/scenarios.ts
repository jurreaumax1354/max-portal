import { fingerprint } from "../nfl-comparison.js";
import { simulate } from "../baseline.js";
import type { Cut } from "./evidence.js";
import { geometry, panel } from "./structures.js";
export type Branch = "all" | "behind" | "level";
export async function experiment(
  c: Cut,
  seed: number,
  trials: number,
  branch: Branch,
) {
  if (
    !Number.isSafeInteger(seed) ||
    seed < 0 ||
    seed > 4294967295 ||
    !Number.isInteger(trials) ||
    trials < 1 ||
    trials > 10000 ||
    !["all", "behind", "level"].includes(branch)
  )
    throw Error("Invalid scenario");
  const { digest, ageHours, excluded, ...bodyOfCut } = c;
  if ((await fingerprint(bodyOfCut)) !== digest)
    throw Error("Frozen input changed");
  const g = await geometry(c),
    teams = [c.game.home.id, c.game.away.id],
    panels = await Promise.all(teams.map((team) => panel(c, g, team)));
  const pools = teams.map((team) =>
    c.included
      .filter((x) => x.packet.team === team)
      .flatMap((x) =>
        x.packet.segments.filter((s) => branch === "all" || s.state === branch),
      ),
  );
  const config = {
    algorithm: `${c.game.sport}-period-bootstrap-v1`,
    seed,
    trials,
    branch,
    cut: c.digest,
    panels: panels.map((x) => x.id),
    geometry: g.id,
    assumption:
      "Resample four historical scoring periods per side with replacement, independently. No venue or player coefficients.",
  };
  const input = await fingerprint(config),
    scores: Record<string, number> = {},
    outcomes = { home: 0, away: 0, tied: 0 },
    totals = [0, 0];
  let state = seed;
  const reason =
    panels.some((x) => x.ci === null) ||
    !g.metrics.some((m) => m.pooled.rates) ||
    pools.some((x) => !x.length)
      ? "Incomplete assessment, common support or branch"
      : null;
  if (!reason)
    for (let n = 0; n < trials; n++) {
      const [home, away] = pools.map((pool, i) => {
        let total = 0;
        for (let j = 0; j < 4; j++) {
          state = (Math.imul(1664525, state) + 1013904223) >>> 0;
          total += pool[Math.floor((state / 4294967296) * pool.length)].points;
        }
        totals[i] += total;
        return total;
      });
      const key = `${home}:${away}`;
      scores[key] = (scores[key] ?? 0) + 1;
      outcomes[home === away ? "tied" : home > away ? "home" : "away"]++;
    }
  const neutral = simulate({ leagueId: c.game.sport }, trials, seed);
  const body = {
    config,
    input,
    reason,
    distribution: reason
      ? null
      : { scores, outcomes, means: totals.map((x) => x / trials) },
    benchmark: {
      version: neutral.algorithmVersion,
      means: [neutral.projectedHomeScore, neutral.projectedAwayScore],
    },
  };
  return { ...body, output: await fingerprint(body), g, panels };
}
export type Experiment = Awaited<ReturnType<typeof experiment>>;
export async function verify(c: Cut, r: Experiment) {
  const { seed, trials, branch } = r.config;
  const rebuilt = await experiment(c, seed, trials, branch);
  if ((await fingerprint(rebuilt)) !== (await fingerprint(r)))
    throw Error("Replay mismatch");
  return rebuilt;
}
export type Quote = {
  game: string;
  source: string;
  published: string;
  observed: string;
  homeSpread: number;
  total: number;
};
export async function decision(c: Cut, r: Experiment, quotes: Quote[] = []) {
  await verify(c, r);
  const market = quotes
    .filter(
      (x) =>
        x.game === c.game.id &&
        x.source.startsWith("fixture://") &&
        Number.isFinite(x.homeSpread) &&
        Number.isFinite(x.total) &&
        new Date(x.published).toISOString() === x.published &&
        new Date(x.observed).toISOString() === x.observed &&
        x.published <= x.observed &&
        x.observed <= c.cutoff,
    )
    .sort((a, b) => a.observed.localeCompare(b.observed));
  const body = {
    version: "shadow-gate-v1",
    game: c.game.id,
    cutoff: c.cutoff,
    source: c.digest,
    scenario: r.output,
    model: null,
    forecast: null,
    confidence: null,
    action: "ABSTAIN" as const,
    reason: r.reason ?? "Synthetic evidence; no validated or approved model",
    market,
    excludedQuotes: quotes.length - market.length,
    gradeEligible: false as const,
  };
  return { ...body, id: await fingerprint(body) };
}
