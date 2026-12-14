import { fingerprint } from "../nfl-comparison.js";
import { utc, unique } from "../studio/evidence.js";
import { evaluate, preregister, type Plan } from "./assessment.js";
import { align, tracking, type Rights } from "./tracking.js";
import type { Source } from "../studio/workspace.js";
// This phase takes no results. A local digest is not a trusted timestamp.
export async function lockPlan(
  plan: Plan,
  cohort: string[],
  training: string[],
  custodian: string,
) {
  if (
    !custodian ||
    [plan.reviewer, plan.benchmark, "MAX-PREDICT"].includes(custodian) ||
    !cohort.length ||
    cohort.some((id) => !id || training.includes(id)) ||
    unique(cohort).length !== cohort.length
  )
    throw Error("Benchmark overlap");
  const id = await preregister(plan),
    body = structuredClone({ id, plan, cohort, training, custodian });
  return { ...body, lock: await fingerprint(body) };
}
export async function unseal(
  s: Source,
  registration: Awaited<ReturnType<typeof lockPlan>>,
  committed: string,
  prior?: string,
) {
  const { plan, cohort, training, custodian } = registration,
    r = await lockPlan(plan, cohort, training, custodian);
  const models = unique(s.trials.map((x) => x.model));
  if (
    r.lock !== committed ||
    models.includes(custodian) ||
    s.trials.some((x) => !cohort.includes(x.game)) ||
    models.some((m) =>
      cohort.some((g) => !s.trials.some((x) => x.game === g && x.model === m)),
    )
  )
    throw Error("Cohort mismatch");
  const report = await evaluate(s, plan, r.id);
  if (prior !== undefined && report.archive !== prior)
    throw Error("Revised archive: new evaluation required");
  return {
    ...report,
    lock: r.lock,
    independentCustody: false,
    counts: {
      games: cohort.length,
      forecasts: s.trials.length,
      abstentions: s.trials.filter((x) => x.p === null).length,
    },
  };
}
type Feed = Parameters<typeof tracking>[1];
export type Spatial = Omit<Feed, "frames"> & {
  validFrom: string;
  validUntil: string;
  clock: "UTC";
  frames: Array<
    Omit<Feed["frames"][number], "positions"> & {
      positions: Array<
        Feed["frames"][number]["positions"][number] & { heading: number }
      >;
    }
  >;
};
export async function normalize(
  r: Rights,
  f: Spatial,
  at: string,
  review: Parameters<typeof align>[3],
  prior?: Parameters<typeof tracking>[3],
) {
  const start = utc(f.validFrom),
    end = utc(f.validUntil);
  if (
    f.clock !== "UTC" ||
    start >= end ||
    f.frames.some(
      (x) =>
        x.time < start ||
        x.time >= end ||
        x.positions.some(
          (p) =>
            !Number.isFinite(p.heading) || p.heading < 0 || p.heading >= 360,
        ),
    )
  )
    throw Error("Invalid coordinate basis");
  const index = await align(r, f, at, review, prior),
    raw = await tracking(r, f, at, prior),
    metres = r.sport === "NFL" ? 0.9144 : 0.3048;
  const frames = index.frames.map((x, i) => ({
    ...x,
    missing: raw.timeline[i].missing,
    quality: x.available
      ? Math.min(...f.frames[i].positions.map((p) => p.confidence))
      : null,
    entities: f.frames[i].positions.map((p) => ({
      id: p.id,
      x: p.x * metres,
      z: p.z * metres,
      yaw: (p.heading * Math.PI) / 180,
      confidence: p.confidence,
    })),
  }));
  return {
    version: "centre-metres-v1",
    game: r.game,
    source: r.source,
    revision: f.revision,
    corrected: f.revision > 1,
    start,
    end,
    clock: f.clock,
    digest: raw.digest,
    alignment: index.reference,
    frames,
    synthetic: true,
  };
}
