export type DiscreteScoringModel = "neg_binomial" | "poisson";
export type DiscreteSport = "MLB" | "NHL";

export interface SportSimulationProfile {
  distribution: DiscreteScoringModel;
  defaultFactor: number;
  negativeBinomialShape: number;
}

export const SPORT_SIMULATION_PROFILES: Record<DiscreteSport, SportSimulationProfile> = {
  MLB: { distribution: "neg_binomial", defaultFactor: 1, negativeBinomialShape: 10 },
  NHL: { distribution: "poisson", defaultFactor: 1, negativeBinomialShape: 10 },
};

export interface DiscreteScoringInput {
  sport: DiscreteSport;
  homeExpectedScore: number;
  awayExpectedScore: number;
  parkOrRinkFactor?: number;
  runs: number;
  seed: number;
}

export interface DiscreteScoringResult {
  scoringModel: DiscreteScoringModel;
  runs: number;
  seed: number;
  expectedHomeScore: number;
  expectedAwayScore: number;
  simulatedHomeWinProb: number;
  simulatedProjectedHomeScore: number;
  simulatedProjectedAwayScore: number;
  simulatedProjectedTotal: number;
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function samplePoisson(mean: number, random: () => number): number {
  if (mean <= 0) return 0;
  // Knuth's exact sampler is efficient for the low scoring rates used by NHL.
  const limit = Math.exp(-mean);
  let product = 1;
  let count = 0;
  do {
    count += 1;
    product *= random();
  } while (product > limit);
  return count - 1;
}

function sampleNegativeBinomial(mean: number, shape: number, random: () => number): number {
  if (mean <= 0) return 0;
  // A negative-binomial variate is the sum of `shape` geometric variates.
  const probability = shape / (shape + mean);
  let total = 0;
  for (let index = 0; index < shape; index += 1) {
    total += Math.floor(Math.log(Math.max(Number.MIN_VALUE, 1 - random())) / Math.log1p(-probability));
  }
  return total;
}

function round(value: number, digits = 3): number {
  return Number(value.toFixed(digits));
}

export function runDiscreteScoringMonteCarlo(input: DiscreteScoringInput): DiscreteScoringResult {
  if (!Number.isInteger(input.runs) || input.runs < 1 || input.runs > 25_000) throw new RangeError("runs must be an integer between 1 and 25000");
  if (!Number.isInteger(input.seed) || input.seed < 0 || input.seed > 2_147_483_647) throw new RangeError("seed must be a non-negative 32-bit integer");
  if (!Number.isFinite(input.homeExpectedScore) || input.homeExpectedScore < 0 || !Number.isFinite(input.awayExpectedScore) || input.awayExpectedScore < 0) throw new RangeError("Expected scores must be finite and non-negative");
  const profile = SPORT_SIMULATION_PROFILES[input.sport];
  if (!profile) throw new RangeError("Unsupported sport");
  const factor = input.parkOrRinkFactor ?? profile.defaultFactor;
  if (!Number.isFinite(factor) || factor <= 0) throw new RangeError("parkOrRinkFactor must be positive and finite");
  const expectedHomeScore = round(input.homeExpectedScore * factor);
  const expectedAwayScore = round(input.awayExpectedScore * factor);
  const random = createRng(input.seed);
  let homeWins = 0;
  let homeSum = 0;
  let awaySum = 0;
  for (let run = 0; run < input.runs; run += 1) {
    const home = profile.distribution === "poisson"
      ? samplePoisson(expectedHomeScore, random)
      : sampleNegativeBinomial(expectedHomeScore, profile.negativeBinomialShape, random);
    const away = profile.distribution === "poisson"
      ? samplePoisson(expectedAwayScore, random)
      : sampleNegativeBinomial(expectedAwayScore, profile.negativeBinomialShape, random);
    homeSum += home;
    awaySum += away;
    if (home > away) homeWins += 1;
    else if (home === away) homeWins += 0.5;
  }
  const simulatedProjectedHomeScore = round(homeSum / input.runs);
  const simulatedProjectedAwayScore = round(awaySum / input.runs);
  return {
    scoringModel: profile.distribution,
    runs: input.runs,
    seed: input.seed,
    expectedHomeScore,
    expectedAwayScore,
    simulatedHomeWinProb: round(homeWins / input.runs, 4),
    simulatedProjectedHomeScore,
    simulatedProjectedAwayScore,
    simulatedProjectedTotal: round(simulatedProjectedHomeScore + simulatedProjectedAwayScore),
  };
}
