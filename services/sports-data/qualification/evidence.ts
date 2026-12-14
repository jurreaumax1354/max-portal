import { utc, unique, type Sport } from "../studio/evidence.js";
import { fingerprint } from "../nfl-comparison.js";
import type { Source } from "../studio/workspace.js";
import { qualify, restrict, review, history } from "../twins/research.js";
export type Sample = {
  provider: string;
  license: "fixture-only";
  sport: Sport;
  external: string;
  canonical: string;
  revision: number;
  published: string;
  received: string;
  expected: string[];
  events: { id: string; cluster: string; clock: number; unit: string }[];
  intervals: {
    unit: string;
    team: string;
    status: "available" | "out";
    from: number;
    until: number;
  }[];
};
export async function reconcile(rows: Sample[], asOf: string) {
  utc(asOf);
  const index = new Map<string, Sample>(),
    map = new Map<string, string>(),
    seen = new Map<string, string>();
  const archive = [];
  for (const r of rows) {
    if (utc(r.received) > asOf) continue;
    if (
      !r.provider.startsWith("fixture://") ||
      r.license !== "fixture-only" ||
      !r.external ||
      !r.canonical ||
      !["NFL", "NBA"].includes(r.sport) ||
      utc(r.published) > r.received ||
      !Number.isSafeInteger(r.revision) ||
      r.revision < 1
    )
      throw Error("Unqualified sample");
    const key = JSON.stringify([r.provider, r.sport, r.external]),
      id = JSON.stringify([r.sport, r.canonical]),
      ref = await fingerprint(r),
      rev = JSON.stringify([key, r.revision]);
    if (
      (map.has(key) && map.get(key) !== id) ||
      (seen.has(rev) && seen.get(rev) !== ref)
    )
      throw Error("Identity or revision conflict");
    if (seen.has(rev)) continue;
    seen.set(rev, ref);
    map.set(key, id);
    archive.push({ key, id, ref, revision: r.revision, received: r.received });
    if ((index.get(key)?.revision ?? 0) < r.revision) index.set(key, r);
  }
  const games = await Promise.all(
    unique([...map.values()])
      .sort()
      .map(async (id) => {
        const feeds = [...index]
          .filter(([key]) => map.get(key) === id)
          .map(([, r]) => r);
        const signatures = await Promise.all(
          feeds.map((r) => fingerprint([r.expected, r.events, r.intervals])),
        );
        const results = feeds.map((r) => {
          const ids = r.events.map((e) => e.id),
            missing = r.expected.filter((x) => !ids.includes(x)),
            extra = ids.filter((x) => !r.expected.includes(x));
          const invalidIntervals = r.intervals.some(
            (x) =>
              !x.team ||
              !x.unit ||
              !["available", "out"].includes(x.status) ||
              !Number.isFinite(x.from) ||
              !Number.isFinite(x.until) ||
              x.from < 0 ||
              x.until <= x.from ||
              r.intervals.some(
                (y) =>
                  y !== x &&
                  x.unit === y.unit &&
                  x.from < y.until &&
                  y.from < x.until,
              ),
          );
          const unknown = r.events
            .filter(
              (e, i) =>
                !e.id ||
                !e.cluster ||
                !Number.isFinite(e.clock) ||
                e.clock < 0 ||
                (i > 0 && r.events[i - 1].clock > e.clock) ||
                !r.intervals.some(
                  (x) =>
                    x.unit === e.unit &&
                    x.status === "available" &&
                    e.clock >= x.from &&
                    e.clock < x.until,
                ),
            )
            .map((x) => x.id);
          return {
            provider: r.provider,
            missing,
            extra,
            unknown,
            invalidIntervals,
            count: ids.length,
            clusters: unique(r.events.map((e) => e.cluster).filter(Boolean))
              .length,
            complete:
              !invalidIntervals &&
              !!ids.length &&
              !unknown.length &&
              unique(ids).length === ids.length &&
              JSON.stringify(ids) === JSON.stringify(r.expected),
          };
        });
        return {
          id,
          results,
          status:
            unique(signatures).length > 1
              ? "CONFLICT"
              : results.every((x) => x.complete)
                ? "SYNTHETIC_COMPLETE"
                : "ABSTAIN",
        };
      }),
  );
  return { version: "sample-v1", archive, games, asOf, operational: false };
}
type Panel = Parameters<typeof review>[0];
export function adjudicate(
  a: Panel,
  labels: Parameters<typeof review>[1],
  reviewer: string,
  resolutions: {
    key: string;
    segment: string;
    value: boolean;
    reason: string;
  }[],
) {
  const r = review(a, labels, reviewer);
  const disagreements = r.pairs.filter((x) => x.agreement === false);
  if (
    resolutions.some(
      (x, i) =>
        !x.reason.trim() ||
        typeof x.value !== "boolean" ||
        !disagreements.some(
          (y) => x.key === y.key && x.segment === y.segment,
        ) ||
        resolutions
          .slice(0, i)
          .some((y) => x.key === y.key && x.segment === y.segment),
    )
  )
    throw Error("Invalid adjudication");
  return a.facts.map((f) => {
    const pairs = r.pairs.filter((x) => x.key === f.key),
      rated = pairs.filter((x) => x.agreement !== null),
      agreed = rated.filter((x) => x.agreement).length,
      decisions = resolutions.filter((x) => x.key === f.key),
      n = rated.length;
    return {
      key: f.key,
      protocol: r.protocol,
      assessment: r.assessment,
      reviewer,
      agreed,
      n,
      agreement: n ? agreed / n : null,
      // Range if every unrated pair were to disagree or to agree.
      missingPairBounds: pairs.length
        ? [agreed / pairs.length, (agreed + pairs.length - n) / pairs.length]
        : null,
      unresolved: pairs.length - agreed - decisions.length,
      decisions,
      sufficientForReview:
        pairs.length > 0 &&
        agreed + decisions.length === pairs.length &&
        f.score !== null,
      validated: false,
    };
  });
}
export async function evidence(s: Source) {
  const q = await qualify(s),
    series = await history(s),
    c = q.c;
  const full = await restrict(c, "1970-01-01T00:00:00.000Z");
  const stability = series.slice(1).flatMap((b, i) =>
    b.teams.flatMap(({ assessment: a }, j) =>
      a.facts.map((f) => {
        const old = series[i].teams[j].assessment,
          prev = old.facts.find((x) => x.key === f.key)?.score;
        return {
          team: a.team,
          key: f.key,
          from: old.id,
          to: a.id,
          delta:
            a.version === old.version && f.score !== null && prev != null
              ? f.score - prev
              : null,
          coverageChanged: old.segments.length !== a.segments.length,
        };
      }),
    ),
  );
  return {
    source: c.digest,
    stability,
    metrics: full.g.metrics.map((m) => ({
      name: m.name,
      opportunities: m.pooled.counts,
      support: m.pooled.support,
      advantage: m.pooled.advantage,
      missing: m.pooled.missing,
      rows: m.rows,
      exclusions: m.withoutOpponent.map((x) => ({
        rival: x.id,
        effect: x.effect,
        after: x.after.gaps,
        removed: unique(
          m.rows.filter((y) => y.rival === x.id).map((y) => y.ref),
        ),
      })),
    })),
  };
}
export function exposure(sample: Sample) {
  return sample.intervals.map((x) => ({
    ...x,
    seconds: x.until - x.from,
    opportunities: sample.events
      .filter(
        (y) =>
          x.status === "available" &&
          x.unit === y.unit &&
          y.clock >= x.from &&
          y.clock < x.until,
      )
      .map((y) => y.id),
  }));
}
