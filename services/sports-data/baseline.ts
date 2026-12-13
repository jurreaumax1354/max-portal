export const BASELINE_VERSION = "neutral-baseline-v1";

function rng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function simulate(
  game: { leagueId: string },
  runs: number,
  seed: number,
) {
  // Explicit neutral baseline until a registered, evidence-backed model is enabled.
  const random = rng(seed);
  const sport = game.leagueId.toLowerCase();
  const baseline = sport.includes("nba")
    ? 110
    : sport.includes("mlb")
      ? 4.5
      : sport.includes("nhl")
        ? 2.8
        : 22;
  let homeWins = 0,
    homeTotal = 0,
    awayTotal = 0,
    marginSquared = 0;
  for (let i = 0; i < runs; i++) {
    const home = Math.max(
      0,
      baseline +
        2.2 +
        (random() + random() + random() + random() - 2) *
          (sport.includes("nba") ? 18 : 10),
    );
    const away = Math.max(
      0,
      baseline +
        (random() + random() + random() + random() - 2) *
          (sport.includes("nba") ? 18 : 10),
    );
    homeTotal += home;
    awayTotal += away;
    marginSquared += (home - away) ** 2;
    if (home >= away) homeWins++;
  }
  const projectedHomeScore = Number((homeTotal / runs).toFixed(1));
  const projectedAwayScore = Number((awayTotal / runs).toFixed(1));
  const homeWinProbability = Number((homeWins / runs).toFixed(4));
  return {
    homeWinProbability,
    awayWinProbability: Number((1 - homeWinProbability).toFixed(4)),
    projectedHomeScore,
    projectedAwayScore,
    projectedSpread: Number(
      (projectedAwayScore - projectedHomeScore).toFixed(1),
    ),
    projectedTotal: Number(
      (projectedHomeScore + projectedAwayScore).toFixed(1),
    ),
    scoreVariance: Number(
      Math.max(
        0,
        marginSquared / runs - ((homeTotal - awayTotal) / runs) ** 2,
      ).toFixed(2),
    ),
    confidence: 0.55,
    algorithmVersion: BASELINE_VERSION,
  };
}
