// Shared scoring operator for the original Desk and offline NFL replay.
export function periodBootstrap(
  pools: readonly (readonly { points: number }[])[],
  seed: number,
  trials: number,
) {
  const scores: Record<string, number> = {};
  const outcomes = { home: 0, away: 0, tied: 0 };
  const totals = [0, 0];
  let state = seed;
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
  return { scores, outcomes, means: totals.map((x) => x / trials) };
}
