import { coherenceIndex } from "./sicm.js";
import { dimensions, type Dimension } from "./sicm-research.js";
export type League = "NFL" | "NBA";
export type Fact = {
  id: string;
  fingerprint: string;
  team: string;
  player: string | null;
  provider: string;
  reference: string;
  published: string | null;
  observed: string | null;
  ingested: string;
  category: string;
  quality: string;
  field: string;
  value: unknown;
};
export type Assessment = {
  team: string;
  version: string;
  ci: number | null;
  results: {
    dimension: Dimension;
    score: number | null;
    explanation: string;
    evidence: string[];
  }[];
};
export type Exposure = {
  id: string;
  team: string;
  game: string;
  opponent: string;
  date: string;
  unit: string;
  context: string;
  events: number;
  n: number;
  player: string;
  role: "attack" | "defense";
};
export type ResearchGame = {
  id: string;
  game: string;
  league: League;
  teams: string[];
  season: number;
  cutoff: string;
  policy: string;
  facts: Fact[];
  excluded: { id: string; reason: string }[];
  panels: Assessment[];
  exposures: Exposure[];
  dossierId?: string;
  matchingPolicy?: string;
  geometry: {
    metric: string;
    change: string;
    beneficiary: string | null;
    support: number;
  }[];
  digest: string;
  synthetic: boolean;
};
const basketball = {
  TI: [
    "plannedScreen",
    "usedScreen",
    "Opening possession followed screen plan",
  ],
  PS: ["lateMake", "lateTurnover", "Late made shot without turnover"],
  FR: ["starterOut", "roleChange", "Starter absence and role change"],
  MG: ["paintEntry", "paintAllowed", "Paint access vs opposing concessions"],
  CP: ["lostBall", "forcedLoss", "Ball losses vs opposing takeaways"],
  CSP: [
    "extraThree",
    "perimeterAllowed",
    "Improved three-point production vs opposing concessions",
  ],
} as const;
export function basketballPanel(
  facts: Fact[],
  team: string,
  rival: string,
): Assessment {
  const results = dimensions.map((dimension) => {
    const [left, right, signal] = basketball[dimension];
    const paired = ["MG", "CP", "CSP"].includes(dimension);
    const lookup = (t: string, f: string) =>
      facts.filter(
        (x) =>
          x.team === t &&
          x.field === f &&
          x.category === "stat" &&
          x.quality === "confirmed" &&
          !x.player,
      );
    const a = lookup(team, left),
      b = lookup(paired ? rival : team, right);
    const evidence = [...a, ...b].map((x) => x.id);
    const x = a[0]?.value,
      y = b[0]?.value;
    if (
      a.length !== 1 ||
      b.length !== 1 ||
      typeof x !== "string" ||
      typeof y !== "string" ||
      !/^([01]){4}$/.test(x) ||
      !/^([01]){4}$/.test(y)
    )
      return {
        dimension,
        score: null,
        explanation: `${signal}: unavailable; need one confirmed four-quarter pair (${left}, ${right}).`,
        evidence,
      };
    const hits = [...x].filter((bit, i) =>
      dimension === "TI"
        ? bit === y[i]
        : bit === "1" && y[i] === (dimension === "PS" ? "0" : "1"),
    ).length;
    return {
      dimension,
      score: 1 + hits,
      explanation: `${signal}: ${hits}/4 quarters. Research proxy, not probability.`,
      evidence,
    };
  });
  const scores = Object.fromEntries(
    results.map((r) => [r.dimension, r.score]),
  ) as Record<Dimension, number | null>;
  return {
    team,
    version: "nba-quarter-research-v1",
    results,
    ci: coherenceIndex(scores),
  };
}
export function differences(previous: ResearchGame, current: ResearchGame) {
  if (
    previous.game !== current.game ||
    previous.league !== current.league ||
    previous.cutoff >= current.cutoff ||
    previous.policy !== current.policy ||
    previous.teams.join("|") !== current.teams.join("|")
  )
    throw Error("Incompatible historical window");
  return current.panels.map((p, i) => {
    const before = previous.panels[i];
    if (!before || before.version !== p.version || before.team !== p.team)
      throw Error("Incompatible specification");
    return p.results.map((r) => ({
      dimension: r.dimension,
      from:
        before.results.find((b) => b.dimension === r.dimension)?.score ?? null,
      to: r.score,
    }));
  });
}
// Each opponent/context cell needs both defenses and both attacks. Never pool unmatched games.
export function sensitivity(rows: Exposure[], teams: string[]) {
  const unique = (k: keyof Exposure) =>
    [...new Set(rows.map((r) => String(r[k])))].sort();
  function measure(data: Exposure[]) {
    const keys = [
      ...new Set(data.map((x) => JSON.stringify([x.opponent, x.context]))),
    ].sort();
    const cells = keys.map((key) => {
      const group = data.filter(
        (x) => JSON.stringify([x.opponent, x.context]) === key,
      );
      const rates = teams.flatMap((team) =>
        ["defense", "attack"].map((role) => {
          const samples = group.filter(
            (r) => r.team === team && r.role === role,
          );
          const n = samples.reduce((s, r) => s + r.n, 0);
          return n ? samples.reduce((s, r) => s + r.events, 0) / n : null;
        }),
      );
      return { key, rates, ids: group.map((r) => r.id) };
    });
    const common = cells.filter(
      (c) => c.rates.length === 4 && !c.rates.includes(null),
    );
    const rates = common.length
      ? [0, 1, 2, 3].map(
          (i) => common.reduce((s, c) => s + c.rates[i]!, 0) / common.length,
        )
      : null;
    const leader = !rates
      ? null
      : rates[0] > rates[2] && rates[3] > rates[1]
        ? teams[0]
        : rates[0] < rates[2] && rates[3] < rates[1]
          ? teams[1]
          : null;
    return { rates, leader, support: common.length, cells };
  }
  const full = measure(rows);
  const checks = ["game", "opponent", "unit", "player", "date"].flatMap((k) =>
    unique(k as keyof Exposure).map((v) => {
      const { leader, support } = measure(
        rows.filter((r) => r[k as keyof Exposure] !== v),
      );
      return { omit: k, value: v, leader, support };
    }),
  );
  return {
    ...full,
    checks,
    stable: !!full.leader && checks.every((c) => c.leader === full.leader),
  };
}
