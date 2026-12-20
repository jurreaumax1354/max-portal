type Scenario = {
  seed: number;
  trials: number;
  chanceA: number;
  chanceB: number;
  successesA: number;
  successesB: number;
  replayVerified: boolean;
};

/** Independent integer oracle for max-sim-what-if 1.0.0. It checks arithmetic, not empirical claims. */
export function verifyScenario(row: Scenario): boolean {
  const { seed, trials, chanceA, chanceB, replayVerified } = row;
  if (
    replayVerified !== true ||
    !Number.isInteger(seed) ||
    seed < 1 ||
    seed > 2147483647 ||
    !Number.isInteger(trials) ||
    trials < 1 ||
    trials > 10000 ||
    ![chanceA, chanceB].every((n) => Number.isInteger(n) && n >= 0 && n <= 100)
  )
    return false;

  let draw = BigInt(seed),
    a = 0,
    b = 0;
  const modulus = 2n ** 32n;
  for (let trial = 0; trial < trials; trial++) {
    draw = (1664525n * draw + 1013904223n) % modulus;
    if (draw * 100n < BigInt(chanceA) * modulus) a++;
    if (draw * 100n < BigInt(chanceB) * modulus) b++;
  }
  return row.successesA === a && row.successesB === b;
}
