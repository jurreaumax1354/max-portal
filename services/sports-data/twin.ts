import type { ResearchGame } from "./investigation.js";
import { sensitivity } from "./investigation.js";
import { SimulationEngine } from "../../max-core/simulation/engine.js";
export const playbackVersion = "possession-replay-v1";
export type Event = {
  index: number;
  start: number;
  end: number;
  side: number;
  player: string;
  score: number[];
  points: number;
  disrupted: boolean;
  source: string[];
  context: string;
  rate: number;
};
export function simulateSequence(
  game: ResearchGame,
  seed: number,
  branch: "baseline" | "opponent",
  omit = "",
) {
  if (
    !Number.isSafeInteger(seed) ||
    seed < 1 ||
    seed > 2147483647 ||
    !game.synthetic
  )
    throw Error("Research simulation unavailable");
  const rows = game.exposures.filter((x) => !omit || x.player !== omit),
    support = sensitivity(rows, game.teams);
  if (
    !support.rates ||
    game.panels.length !== 2 ||
    game.panels.some((p) => p.ci === null)
  )
    return null;
  const model = new SimulationEngine<Event[]>({
    id: playbackVersion,
    version: "1",
    dependencies: [game.digest],
    confidence: 0,
    initial: [],
    step(_, ctx) {
      let state = Number(ctx.inputs.seed);
      const draw = () =>
        (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
      const score = [0, 0];
      return Array.from({ length: 6 }, (_, index) => {
        const side = index % 2;
        const shared = support.cells.filter((c) => !c.rates.includes(null));
        const cell = shared[Math.floor(draw() * shared.length)];
        const candidates = rows.filter(
          (r) =>
            JSON.stringify([r.opponent, r.context]) === cell.key &&
            r.role === "attack" &&
            r.team === game.teams[side],
        );
        const player =
          candidates[Math.floor(draw() * candidates.length)].player;
        const rate =
          cell.rates[branch === "baseline" ? side * 2 + 1 : (1 - side) * 2]!;
        const disrupted = draw() < rate;
        // Explicit binary stress experiment: every uninterrupted possession finishes; no calibrated scoring model.
        const points = disrupted ? 0 : game.league === "NBA" ? 2 : 6;
        score[side] += points;
        return {
          index,
          start: index * 4,
          end: index * 4 + 4,
          side,
          player,
          points,
          disrupted,
          score: [...score],
          source: [...new Set(cell.ids)],
          context: cell.key,
          rate,
        };
      });
    },
  });
  const events = model.advance({ seed, branch, omit });
  if (!model.verifyReplay().valid) throw Error("Replay divergence");
  return {
    events,
    seed,
    branch,
    omit,
    version: playbackVersion,
    snapshot: game.id,
    digest: game.digest,
  };
}
export type Sequence = NonNullable<ReturnType<typeof simulateSequence>>;
export function frame(
  league: ResearchGame["league"],
  sequence: Sequence,
  time: number,
) {
  if (!Number.isFinite(time)) throw Error("Invalid clock");
  const t = Math.min(24, Math.max(0, time)),
    index = Math.min(5, Math.floor(t / 4)),
    event = sequence.events[index],
    u = (t - event.start) / 4;
  const nba = league === "NBA",
    count = nba ? 5 : 11,
    sign = event.side ? -1 : 1;
  const progress = (1 - Math.cos(Math.PI * Math.min(1, u / 0.88))) / 2;
  // Normalized blocking, coverage and cut routes, not tracked coordinates.
  const flip = index % 3 === 1 ? -1 : 1;
  const actors = Array.from({ length: 2 * count }, (_, i) => {
    const side = +(i >= count),
      def = side !== event.side,
      k = i % count;
    const wing = k % 2 ? 1 : -1;
    let x: number, z: number;
    if (nba) {
      // Point, two wings and two baseline cutters. The defender shades the lane.
      x =
        [-0.29, 0.12, 0.28, 0.51, 0.63][k] +
        [0.87, 0.39, 0.23, 0.25, 0.08][k] * progress;
      z =
        [0.03, 0.55, -0.55, 0.78, -0.77][k] +
        Math.sin(Math.PI * progress) * [0.18, 0.12, -0.11, -0.45, 0.42][k];
      if (def) {
        x += k === 0 && event.disrupted ? 0.055 : 0.095;
        z *= 0.85;
      }
    } else if (k === 0) {
      x = -0.19 - 0.065 * Math.sin(progress * Math.PI);
      z = -0.06 * progress;
      if (def) {
        x = 0.4 + 0.23 * progress;
        z = 0.32 - 0.15 * progress;
      }
    } else if (k <= 5) {
      // Five blockers absorb the initial rush.
      z = (k - 3) * 0.12;
      x = -0.05 - 0.1 * progress + 0.012 * Math.abs(k - 3) + (def ? 0.084 : 0);
      if (def && event.disrupted && k === 5) {
        x -= 0.22 * progress;
        z -= 0.24 * progress;
      }
    } else if (k === 6) {
      x = -0.26 + 0.49 * progress + (def ? 0.28 : 0);
      z = -0.23 - 0.2 * progress;
    } else {
      const wide = k >= 9;
      x =
        -0.04 +
        (wide ? 0.92 : 0.57) * progress +
        (def ? 0.12 - 0.1 * progress : 0);
      z =
        wing * ((wide ? 0.81 : 0.4) - (wide ? 0.29 : 0.12) * progress) +
        (def ? 0.095 * wing : 0);
    }
    const jump =
      nba && k === 0
        ? Math.max(0, Math.sin(((u - (def ? 0.61 : 0.56)) * Math.PI) / 0.24))
        : 0;
    return {
      side,
      k,
      x: sign * x,
      z: z * flip,
      phase: progress * (nba || k > 5 ? 29 : 10) + k,
      jump,
    };
  });
  const owner = actors[event.side * count],
    target = actors[event.side * count + (nba ? 0 : 9)];
  const flight = Math.max(
    0,
    Math.min(1, (u - (nba ? 0.7 : 0.48)) / (nba ? 0.22 : 0.44)),
  );
  const destination = event.disrupted
    ? { x: owner.x - 0.09 * sign, z: owner.z + 0.2 }
    : nba
      ? { x: 0.89 * sign, z: 0 }
      : target;
  const release = nba ? 2.45 : 1.4;
  const dribble = 0.18 + 1.12 * Math.abs(Math.cos(u * 25));
  const ball = {
    x: owner.x + (destination.x - owner.x) * flight,
    z: owner.z + (destination.z - owner.z) * flight,
    height:
      nba && u < 0.7
        ? dribble + (release - dribble) * Math.max(0, (u - 0.56) / 0.14)
        : event.disrupted
          ? release * (1 - flight) + 0.13 * flight
          : release +
            (nba ? 0.6 : 0) * flight +
            (nba ? 1.6 : 3.3) * Math.sin(flight * Math.PI) -
            (nba ? Math.max(0, u - 0.92) * 28 : 0),
  };
  return {
    t,
    event,
    actors,
    ball,
    score:
      u >= 0.92 ? event.score : (sequence.events[index - 1]?.score ?? [0, 0]),
  };
}
