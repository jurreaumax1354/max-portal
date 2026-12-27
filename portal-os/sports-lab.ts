import {
  simulate,
  BASELINE_VERSION,
} from "../services/sports-data/baseline.js";
import { gradePrediction } from "../services/sports-accuracy/grade.js";

type Play = [
  clock: string,
  side: "HOME" | "AWAY",
  points: 1 | 2 | 3,
  scorer: string,
  assist?: string,
];
type Fixture = {
  id: string;
  home: string;
  away: string;
  opening: [number, number];
  plays: Play[];
  box: [number, number];
  seed: number;
};

// Synthetic final two minutes; no rights to broadcast footage assumed.
const fixtures: Fixture[] = [
  {
    id: "SYN-001",
    home: "Orbit",
    away: "Comets",
    seed: 1201,
    opening: [78, 81],
    plays: [
      ["01:52", "HOME", 2, "Sol", "Ren"],
      ["01:24", "AWAY", 3, "Ira", "Fox"],
      ["01:08", "HOME", 3, "Pax", "Ren"],
      ["00:38", "HOME", 2, "Sol", "Ren"],
      ["00:09", "HOME", 3, "Pax", "Sol"],
    ],
    box: [88, 84],
  },
  {
    id: "SYN-002",
    home: "Tides",
    away: "Summit",
    seed: 1202,
    opening: [95, 93],
    plays: [
      ["01:47", "AWAY", 3, "Ray", "Kit"],
      ["01:21", "HOME", 2, "Kai", "Vale"],
      ["00:45", "AWAY", 2, "Dee", "Kit"],
      ["00:03", "AWAY", 1, "Ray"],
    ],
    box: [97, 99],
  },
];

export function reconcilePeriod({
  id,
  home,
  away,
  opening,
  plays,
  box,
}: Fixture) {
  if (!plays.length || !opening.every((n) => Number.isSafeInteger(n) && n >= 0))
    throw Error("Invalid opening score or empty period");
  let [homeScore, awayScore] = opening;
  let previous = 120;
  let run = 0;
  const assists = new Map<string, number>();
  const moments = plays.map(([clock, side, points, scorer, assist], index) => {
    if (!/^[01]:[0-5]\d$/.test(clock) && !/^0[01]:[0-5]\d$/.test(clock))
      throw Error("Invalid clock");
    const [minutes, seconds] = clock.split(":").map(Number);
    const remaining = minutes * 60 + seconds;
    if (
      remaining >= previous ||
      !["HOME", "AWAY"].includes(side) ||
      ![1, 2, 3].includes(points) ||
      !scorer ||
      (assist && (assist === scorer || points === 1))
    )
      throw Error("Ambiguous play");
    previous = remaining;
    const before = homeScore - awayScore;
    if (side === "HOME") homeScore += points;
    else awayScore += points;
    const team = side === "HOME" ? home : away;
    const margin = homeScore - awayScore;
    const delta = margin - before;
    run = run * delta > 0 ? run + delta : delta;
    const key = side + ":" + assist;
    if (assist) assists.set(key, (assists.get(key) ?? 0) + points);
    return {
      ref: id + "-PLAYS#" + (index + 1),
      remaining,
      team,
      points,
      scorer,
      assist: assist ?? null,
      assistedPoints: assist ? assists.get(key)! : 0,
      homeScore,
      awayScore,
      margin,
      unanswered: Math.abs(run),
      leadChange: before * margin < 0,
    };
  });
  if (
    homeScore !== box[0] ||
    awayScore !== box[1] ||
    homeScore === awayScore ||
    ![homeScore, awayScore].every(Number.isSafeInteger)
  )
    throw Error("Unverified final");
  const winner: "HOME" | "AWAY" = homeScore > awayScore ? "HOME" : "AWAY";
  const sources: [string, string] = [id + "-PLAYS", id + "-BOX"];
  return { id, home, away, homeScore, awayScore, winner, sources, moments };
}

export function verifiedFixture() {
  const { moments, ...result } = reconcilePeriod(fixtures[0]);
  return result;
}

const trials = 2000;
export function sportsLab() {
  const games = fixtures.map((fixture) => {
    // Fixed pregame baseline: no play, box or team information enters the forecast.
    const forecast = simulate({ leagueId: "league_nba" }, trials, fixture.seed);
    const game = reconcilePeriod(fixture);
    const grade = gradePrediction(forecast, game.homeScore, game.awayScore);
    const gem = game.moments.reduce((a, b) =>
      a.assistedPoints >= b.assistedPoints ? a : b,
    );
    const p = forecast.homeWinProbability;
    return {
      ...game,
      seed: fixture.seed,
      forecast,
      grade,
      gem,
      samplingError: Math.sqrt((p * (1 - p)) / trials),
    };
  });
  const count = games.length;
  const mean = (f: (g: (typeof games)[number]) => number) =>
    games.reduce((sum, g) => sum + f(g), 0) / count;
  const observed = mean((g) => Number(g.winner === "HOME"));
  const expected = mean((g) => g.forecast.homeWinProbability);
  return {
    games,
    model: BASELINE_VERSION,
    trials,
    calibration: {
      count,
      observed,
      expected,
      gap: Math.abs(expected - observed),
      meanBrier: mean((g) => g.grade.brierScore),
    },
  };
}
