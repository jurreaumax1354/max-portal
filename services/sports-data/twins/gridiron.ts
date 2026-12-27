import {
  SimulationEngine,
  type SimulationModel,
} from "../../../max-core/simulation/engine.js";

export const limits = {
  seed: [1, 2147483647],
  down: [1, 4],
  distance: [1, 25],
  yard: [10, 80],
  margin: [-50, 50],
  seconds: [1, 3600],
  offset: [-8, 8],
  depth: [3, 18],
  spread: [0, 1],
  blitz: [0, 1],
};
export type Play = Record<keyof typeof limits, number>;
export const initial: Play = {
  seed: 42,
  down: 2,
  distance: 6,
  yard: 45,
  margin: 0,
  seconds: 120,
  offset: 0,
  depth: 10,
  spread: 1,
  blitz: 0,
};
export function valid(v: unknown): v is Play {
  if (
    !v ||
    typeof v !== "object" ||
    Object.keys(v).length !== Object.keys(limits).length
  )
    return false;
  return (Object.keys(limits) as (keyof Play)[]).every((k) => {
    const n = (v as Play)[k],
      [lo, hi] = limits[k];
    return Number.isInteger(n) && n >= lo && n <= hi;
  });
}
export type Rates = {
  rush: number;
  completion: number;
  version: string;
  dataset: string;
};
export const generic: Rates = {
  rush: 0.2,
  completion: 0.6,
  version: "synthetic/1",
  dataset: "fixture",
};
export type Point = [number, number];
export type Frame = {
  event: string;
  qb: Point;
  receiver: Point;
  edge: Point;
  safety: Point;
  ball: Point;
  height: number;
};
const clamp = (x: number) => Math.min(1, Math.max(0, x));
function approach(a: Point, b: Point, speed: number): Point {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const t = Math.min(1, speed / (Math.sqrt(dx * dx + dz * dz) || 1));
  return [a[0] + dx * t, a[1] + dz * t];
}
// Synthetic two-on-two drill. No measured coordinates or fitted context effects.
function resolve(s: Play, r: Rates) {
  let seed = s.seed;
  function draw() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  draw();
  const late = s.seconds <= 120 && s.margin < 0;
  const rush = clamp(
    r.rush +
      0.09 * s.blitz +
      (s.distance <= 3 ? 0.08 : 0) -
      (late ? 0.12 : 0) -
      (s.down >= 3 && s.distance > 6 ? 0.1 : 0),
  );
  const completion = clamp(
    r.completion - 0.12 * s.blitz - 0.01 * (s.depth - 10) + 0.03 * s.spread,
  );
  const running = draw() < rush;
  const caught = !running && draw() < completion;
  const wide = s.spread ? 16 : 8;
  let qb: Point = [s.yard - 3, s.offset],
    receiver: Point = [s.yard, wide],
    edge: Point = [s.yard + 1, -4],
    safety: Point = [s.yard + (s.blitz ? 10 : 5), wide + 2];
  const frames: Frame[] = [];
  function record(event: string, ball: Point = qb, height = 1) {
    frames.push({ event, qb, receiver, edge, safety, ball, height });
  }
  record("Snap");
  qb = [qb[0] - 1, qb[1] + (s.blitz ? 2 : 0)];
  edge = approach(edge, qb, s.blitz ? 4 : 2);
  receiver = approach(receiver, [s.yard + s.depth, wide], 5);
  record(s.blitz ? "Pressure" : "Pocket");
  if (running) {
    const lane: Point = [100, qb[1] + (draw() < 0.5 ? -8 : 8)];
    const speed = 4 + draw() * 3;
    for (let i = 0; i < 6; i++) {
      qb = approach(qb, lane, speed);
      edge = approach(edge, qb, 5);
      safety = approach(safety, qb, 6);
      const contact = [edge, safety].some(
        ([x, z]) => (x - qb[0]) ** 2 + (z - qb[1]) ** 2 <= 1,
      );
      record(
        qb[0] >= 100
          ? "Touchdown"
          : contact
            ? "Tackle"
            : i === 5
              ? "Drill limit"
              : "Rush",
      );
      if (contact || qb[0] >= 100) break;
    }
  } else {
    record("Release");
    const target: Point = [s.yard + s.depth, wide];
    for (let i = 1; i <= 4; i++) {
      receiver = approach(receiver, target, 4);
      safety = approach(safety, receiver, 2);
      const t = i / 4;
      record(
        i === 4 ? (caught ? "Complete" : "Incomplete") : "Flight",
        [qb[0] + t * (target[0] - qb[0]), qb[1] + t * (wide - qb[1])],
        i === 4 && !caught ? 0 : 1 + 12 * t * (1 - t),
      );
    }
  }
  const last = frames[frames.length - 1];
  return {
    frames,
    action: running ? "Rush" : "Pass",
    rush,
    completion,
    outcome: last.event,
    yards: running || caught ? last.ball[0] - s.yard : 0,
  };
}
export function simulate(s: Play, r: Rates = generic) {
  if (
    !valid(s) ||
    ![r.rush, r.completion].every(
      (x) => Number.isFinite(x) && x >= 0 && x <= 1,
    ) ||
    !r.dataset ||
    !r.version
  )
    throw Error("Missing or invalid drill inputs");
  type Result = ReturnType<typeof resolve>;
  const model: SimulationModel<Result | null> = {
    id: "max-sim-gridiron",
    version: "1",
    initial: null,
    confidence: 0,
    dependencies: [r.version, r.dataset],
    step(_, ctx) {
      return resolve(ctx.inputs.play as Play, ctx.inputs.rates as Rates);
    },
  };
  const engine = new SimulationEngine(model);
  const result = engine.advance({ play: s, rates: r })!;
  return {
    ...result,
    verified: engine.verifyReplay().valid,
    algorithm: model.version,
    play: s,
    rates: r,
  };
}
