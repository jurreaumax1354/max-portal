// Official regular-season logs. This adapter does not infer individual plays.
export type Provenance =
  | "DIRECTLY OBSERVED"
  | "SOURCE-DERIVED"
  | "STATISTICALLY ESTIMATED"
  | "MODEL-INFERRED"
  | "SYNTHETIC"
  | "UNKNOWN";
const base = "https://www.nfl.com/players/lamar-jackson/stats/";
const player = "nfl_player_lamar-jackson";
const version = "qb-share/1";
const dataset = "nfl-reg-22-23/1";
const rows: [
  number,
  number,
  string,
  string,
  number,
  number,
  number,
  number,
  number,
  number,
][] = [
  [2022, 1, "2022-09-11", "@Jets", 30, 17, 213, 1, 6, 17],
  [2022, 2, "2022-09-18", "Dolphins", 29, 21, 318, 0, 9, 119],
  [2022, 3, "2022-09-25", "@Patriots", 29, 18, 218, 1, 11, 107],
  [2022, 4, "2022-10-02", "Bills", 29, 20, 144, 2, 11, 73],
  [2022, 5, "2022-10-09", "Bengals", 32, 19, 174, 1, 12, 58],
  [2022, 6, "2022-10-16", "@Giants", 32, 17, 210, 1, 7, 77],
  [2022, 7, "2022-10-23", "Browns", 16, 9, 120, 0, 10, 59],
  [2022, 8, "2022-10-27", "@Buccaneers", 38, 27, 238, 0, 9, 43],
  [2022, 9, "2022-11-07", "@Saints", 22, 12, 133, 0, 11, 82],
  [2022, 11, "2022-11-20", "Panthers", 33, 24, 209, 1, 11, 31],
  [2022, 12, "2022-11-27", "@Jaguars", 32, 16, 254, 0, 14, 89],
  [2022, 13, "2022-12-04", "Broncos", 4, 3, 11, 0, 1, 9],
  [2023, 1, "2023-09-10", "Texans", 22, 17, 169, 1, 6, 38],
  [2023, 2, "2023-09-17", "@Bengals", 33, 24, 237, 0, 12, 54],
  [2023, 3, "2023-09-24", "Colts", 31, 22, 202, 0, 14, 101],
  [2023, 4, "2023-10-01", "@Browns", 19, 15, 186, 0, 9, 27],
  [2023, 5, "2023-10-08", "@Steelers", 38, 22, 236, 1, 6, 45],
  [2023, 6, "2023-10-15", "@Titans", 30, 21, 223, 1, 13, 62],
  [2023, 7, "2023-10-22", "Lions", 27, 21, 357, 0, 9, 36],
  [2023, 8, "2023-10-29", "@Cardinals", 27, 18, 157, 0, 5, 17],
  [2023, 9, "2023-11-05", "Seahawks", 26, 21, 187, 0, 10, 60],
  [2023, 10, "2023-11-12", "Browns", 23, 13, 223, 2, 8, 41],
  [2023, 11, "2023-11-16", "Bengals", 26, 16, 264, 0, 9, 54],
  [2023, 12, "2023-11-26", "@Chargers", 32, 18, 177, 0, 11, 39],
  [2023, 14, "2023-12-10", "Rams", 43, 24, 316, 1, 11, 70],
  [2023, 15, "2023-12-17", "@Jaguars", 24, 14, 171, 1, 12, 97],
  [2023, 16, "2023-12-25", "@49ers", 35, 23, 252, 0, 7, 45],
  [2023, 17, "2023-12-31", "Dolphins", 21, 18, 321, 0, 6, 35],
];
export const games = rows.map(
  ([
    season,
    week,
    date,
    opponent,
    attempts,
    complete,
    passYards,
    interceptions,
    rushes,
    rushYards,
  ]) => ({
    player,
    season,
    week,
    date,
    opponent,
    attempts,
    complete,
    passYards,
    interceptions,
    rushes,
    rushYards,
    game: "nfl_" + season + "_REG_BAL_" + week,
    phase: "REG",
    source: base + "logs/" + season + "/",
    dataset,
  }),
);
type Game = (typeof games)[number];
const reference = new Map([
  [2022, [12, 326, 203, 2242, 7, 112, 764]],
  [2023, [16, 457, 307, 3678, 7, 148, 821]],
]);
function totals(group: Game[]) {
  const sum = (get: (g: Game) => number) =>
    group.reduce((s, g) => s + get(g), 0);
  return {
    games: group.length,
    attempts: sum((g) => g.attempts),
    complete: sum((g) => g.complete),
    passYards: sum((g) => g.passYards),
    interceptions: sum((g) => g.interceptions),
    rushes: sum((g) => g.rushes),
    rushYards: sum((g) => g.rushYards),
  };
}
export function partition(input: Game[]) {
  const seen = new Set<string>();
  for (const g of input) {
    const original = rows.find((r) => r[0] === g.season && r[1] === g.week);
    if (
      !original ||
      g.player !== player ||
      g.phase !== "REG" ||
      g.dataset !== dataset ||
      g.source !== base + "logs/" + g.season + "/" ||
      g.game !== "nfl_" + g.season + "_REG_BAL_" + g.week ||
      seen.has(g.game) ||
      JSON.stringify([
        g.season,
        g.week,
        g.date,
        g.opponent,
        g.attempts,
        g.complete,
        g.passYards,
        g.interceptions,
        g.rushes,
        g.rushYards,
      ]) !== JSON.stringify(original) ||
      g.complete + g.interceptions > g.attempts
    )
      throw Error("Unverified or duplicate game");
    seen.add(g.game);
  }
  function season(y: number) {
    const group = input
      .filter((g) => g.season === y)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (
      JSON.stringify(Object.values(totals(group))) !==
      JSON.stringify(reference.get(y))
    )
      throw Error("Incomplete season or career total mismatch");
    return group;
  }
  const train = season(2022),
    validation = season(2023);
  if (train[train.length - 1].date >= validation[0].date)
    throw Error("Overlapping samples");
  return { train, validation };
}
export function probability(p: number, yes: number, n: number) {
  if (
    !Number.isFinite(p) ||
    p <= 0 ||
    p >= 1 ||
    !Number.isSafeInteger(n) ||
    n <= 0 ||
    !Number.isSafeInteger(yes) ||
    yes < 0 ||
    yes > n
  )
    throw Error("No valid probability reference");
  const observed = yes / n;
  return {
    n,
    p,
    observed,
    bias: p - observed,
    brier: observed * (1 - p) ** 2 + (1 - observed) * p * p,
    logLoss: -observed * Math.log(p) - (1 - observed) * Math.log1p(-p),
  };
}
export function regression(
  prediction: number,
  actual: number[],
  interval: [number, number],
) {
  const [lo, hi] = interval;
  if (
    !actual.length ||
    ![prediction, ...actual, lo, hi].every(Number.isFinite) ||
    lo > hi
  )
    throw Error("Missing numerical reference");
  const errors = actual.map((v) => prediction - v);
  const mean = (f: (e: number) => number) =>
    errors.reduce((s, e) => s + f(e), 0) / errors.length;
  return {
    errors,
    bias: mean((e) => e),
    mae: mean(Math.abs),
    rmse: Math.sqrt(mean((e) => e * e)),
    coverage: actual.filter((v) => v >= lo && v <= hi).length / actual.length,
    interval,
  };
}
export function dossier() {
  const { train, validation } = partition(games);
  const fit = totals(train),
    check = totals(validation);
  type Counts = typeof fit;
  function rate(
    definition: string,
    num: (g: Counts) => number,
    den: (g: Counts) => number,
    peer: number,
  ) {
    const estimate = (c: Counts) => (num(c) + 0.5) / (den(c) + 1);
    const p = estimate(fit);
    // Delete one game at a time so attempts within a game stay together.
    const leave = train.map((g) =>
      estimate(totals(train.filter((h) => h !== g))),
    );
    const mean = leave.reduce((s, v) => s + v, 0) / leave.length;
    const se = Math.sqrt(
      ((leave.length - 1) / leave.length) *
        leave.reduce((s, v) => s + (v - mean) ** 2, 0),
    );
    return {
      definition,
      source: base + "logs/2022/",
      version,
      dataset,
      range: [train[0].date, train[train.length - 1].date],
      sample: den(fit),
      provenance: "STATISTICALLY ESTIMATED" as Provenance,
      p,
      jackknifeSE: se,
      validation: probability(p, num(check), den(check)),
      peer: probability(peer, num(check), den(check)),
    };
  }
  const yards = train.map((g) => g.passYards);
  return {
    player,
    name: "Lamar Jackson",
    position: "QB",
    team: "BAL",
    version,
    dataset,
    games,
    fit,
    check,
    reference: base + "career",
    peerSource: "https://www.nfl.com/players/josh-allen/stats/career",
    completion: rate(
      "Completions / attempts",
      (g) => g.complete,
      (g) => g.attempts,
      359 / 567,
    ),
    rush: rate(
      "Rushes / (attempts + rushes)",
      (g) => g.rushes,
      (g) => g.rushes + g.attempts,
      124 / (567 + 124),
    ),
    yards: regression(
      fit.passYards / fit.games,
      validation.map((g) => g.passYards),
      [Math.min(...yards), Math.max(...yards)],
    ),
    tracking: null,
    plays: null,
    postseason: null,
    finalTest: null,
    independentReview: null,
  };
}
