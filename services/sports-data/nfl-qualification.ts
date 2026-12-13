import { fingerprint } from "./nfl-comparison.js";
export const qualificationPolicy = "nfl-pressure-dependency-v1";
export type Link = {
  game: string;
  date: string;
  team: string;
  rival: string;
  observation: string;
  source: string;
  digest: string;
  published: string;
  observed: string;
  ingested: string;
  play: string;
  hash: string;
  possession: string | null;
  drive: string | null;
  // Focal defense, opposing offense, opposing defense, focal offense.
  unit: number;
  pressure: boolean | null;
  reason: string | null;
  measures: string[];
};
export type Frame = {
  id: string;
  target: string;
  focus: string;
  opponent: string;
  start: string;
  cutoff: string;
  version: string;
  links: Link[];
};
const distinct = <T>(xs: T[]) => [...new Set(xs)];
const key = (...xs: unknown[]) => JSON.stringify(xs);
function groups<T>(xs: T[], by: (x: T) => string) {
  const map = new Map<string, T[]>();
  for (const x of xs) {
    const k = by(x);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(x);
  }
  return [...map.values()];
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const playKey = (x: Link) => key(x.game, x.play);
const cluster = (x: Link, k: "drive" | "possession") =>
  x[k] ? key(x.game, x[k]) : null;
const instant = (s: string) =>
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;
export function impact(a: number | null, b: number | null) {
  if (a === null || b === null) return "UNASSESSABLE";
  if (Math.abs(b) < 1e-12 && Math.abs(a) >= 1e-12) return "DISAPPEARS";
  if (Math.abs(a) < 1e-12)
    return Math.abs(b) < 1e-12 ? "CONSISTENT" : "EMERGES";
  if (Math.sign(a) !== Math.sign(b)) return "REVERSES";
  return Math.abs(b) + 1e-12 < Math.abs(a) ? "WEAKENS" : "CONSISTENT";
}
// Every cluster has equal weight inside its own unit; never mix rush and block denominators.
function summary(rows: Link[], by?: "drive" | "possession" | "rival") {
  if (by && rows.some((x) => !x[by])) return null;
  const units = [0, 1, 2, 3].map((i) => {
    const xs = rows.filter((x) => x.unit === i);
    const cells = by
      ? groups(xs, (x) => (by === "rival" ? x.rival : cluster(x, by)!))
      : xs.map((x) => [x]);
    return {
      plays: xs.length,
      groups: cells.length,
      rate: cells.length
        ? mean(cells.map((g) => mean(g.map((x) => Number(x.pressure)))))
        : null,
    };
  });
  if (units.some((u) => u.rate === null)) return null;
  const [a, b, c, d] = units.map((u) => u.rate!);
  return { units, defense: a - c, protection: b - d };
}
export async function qualify(input: Frame[], from: string, asOf: string) {
  if (!instant(from) || !instant(asOf) || from > asOf)
    throw Error("Invalid UTC window");
  const excluded: { id: string; reason: string }[] = [],
    rows: Link[] = [],
    frames: Frame[] = [];
  let invalid = false,
    unknown = false,
    incomplete = false;
  const refs: string[] = [];
  for (const f of [...input].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!instant(f.cutoff) || !instant(f.start) || f.start > f.cutoff) {
      invalid = true;
      excluded.push({ id: f.id, reason: "invalid window" });
      continue;
    }
    if (f.cutoff > asOf || f.cutoff < from) {
      excluded.push({ id: f.id, reason: "outside snapshot window" });
      continue;
    }
    frames.push(f);
    if (
      ![f.id, f.target, f.focus, f.opponent, f.version].every((v) => v?.trim())
    )
      unknown = true;
    const n = rows.length;
    for (const x of f.links) {
      const ref = key(f.id, x.observation, x.play);
      if (![x.date, x.published, x.observed, x.ingested].every(instant)) {
        invalid = true;
        excluded.push({ id: ref, reason: "unknown time" });
        continue;
      }
      if (
        x.date < from ||
        x.date < f.start ||
        [x.date, x.published, x.observed, x.ingested].some((t) => t > f.cutoff)
      ) {
        excluded.push({ id: ref, reason: "outside historical boundary" });
        continue;
      }
      if (
        ![
          x.game,
          x.team,
          x.rival,
          x.play,
          x.hash,
          x.source,
          x.observation,
          x.digest,
        ].every((v) => v?.trim())
      ) {
        unknown = true;
        excluded.push({ id: ref, reason: "UNKNOWN identity" });
        continue;
      }
      if (
        ![0, 1, 2, 3].includes(x.unit) ||
        x.team !== ([0, 3].includes(x.unit) ? f.focus : f.opponent) ||
        x.team === x.rival
      ) {
        invalid = true;
        excluded.push({ id: ref, reason: "unit identity conflict" });
        continue;
      }
      if (typeof x.pressure !== "boolean") {
        excluded.push({ id: ref, reason: x.reason ?? "unknown opportunity" });
        if (x.reason !== "not an opportunity") incomplete = true;
        continue;
      }
      rows.push(x);
      refs.push(ref);
    }
    if (!summary(rows.slice(n))) incomplete = true;
  }
  for (const group of groups(frames, (f) => f.target))
    if (distinct(group.map((f) => key(f.focus, f.opponent))).length > 1)
      invalid = true;
  const overlaps = frames.flatMap((a, i) =>
    frames.slice(i + 1).flatMap((b) => {
      const start = [a.start, b.start, from].sort().at(-1)!,
        end = [a.cutoff, b.cutoff].sort()[0];
      return start <= end ? [{ ids: [a.id, b.id], start, end }] : [];
    }),
  );
  // Index occurrences, not object identity: a reused packet may be the same object.
  const positions = rows.map((_, i) => i);
  function repeated(
    by: (x: Link) => string | null,
    scope: "all" | "frame" | "packet" = "all",
  ) {
    return groups(
      positions.filter((i) => by(rows[i])),
      (i) => by(rows[i])!,
    )
      .filter((g) => {
        if (scope === "all") return g.length > 1;
        return (
          distinct(
            g.map((i) => {
              const id = JSON.parse(refs[i])[0];
              return scope === "frame"
                ? id
                : key(id, rows[i].observation, rows[i].source, rows[i].digest);
            }),
          ).length > 1
        );
      })
      .map((g) => ({ value: by(rows[g[0]]), refs: g.map((i) => refs[i]) }));
  }
  const relationships = {
    plays: repeated(playKey),
    exact: repeated((x) => key(x.observation, x.play, x.hash)),
    observations: repeated((x) => x.observation, "packet"),
    sources: repeated((x) => x.source, "packet"),
    fingerprints: repeated((x) => x.digest, "packet"),
    playHashes: repeated((x) => x.hash),
    withinGame: repeated((x) => x.game),
    games: repeated((x) => x.game, "frame"),
    rivals: repeated((x) => x.rival, "frame"),
    drives: repeated((x) => cluster(x, "drive")),
    possessions: repeated((x) => cluster(x, "possession")),
    opponents: groups(frames, (x) => x.opponent)
      .filter((g) => g.length > 1)
      .map((g) => g.map((f) => f.id)),
    overlaps,
    measurementReuse: rows.flatMap((x, i) =>
      x.measures.length > 1 ? [{ ref: refs[i], measures: x.measures }] : [],
    ),
  };
  const unique: Link[] = [],
    removed: string[] = [];
  for (const g of groups(rows, playKey)) {
    const [first, ...rest] = g;
    unique.push(first);
    for (const x of rest) {
      if (
        key(
          x.hash,
          x.unit,
          x.pressure,
          x.team,
          x.rival,
          x.drive,
          x.possession,
          x.date,
        ) !==
        key(
          first.hash,
          first.unit,
          first.pressure,
          first.team,
          first.rival,
          first.drive,
          first.possession,
          first.date,
        )
      )
        invalid = true;
    }
  }
  const seen = new Set<string>();
  rows.forEach((x, i) => {
    if (seen.has(playKey(x))) removed.push(refs[i]);
    seen.add(playKey(x));
  });
  for (const field of ["observation", "digest", "source"] as const)
    for (const g of groups(rows, (x) => x[field]))
      if (distinct(g.map((x) => key(x.game, x.digest, x.date))).length > 1)
        invalid = true;
  const counts = {
    raw: rows.length,
    plays: unique.length,
    duplicates: removed.length,
    games: distinct(rows.map((x) => x.game)),
    opponents: distinct(rows.map((x) => x.rival)),
    targets: distinct(frames.map((f) => f.target)),
    drives: distinct(
      unique.flatMap((x) => (x.drive ? [cluster(x, "drive")] : [])),
    ).length,
    possessions: distinct(
      unique.flatMap((x) => (x.possession ? [cluster(x, "possession")] : [])),
    ).length,
    unknownDrive: unique.filter((x) => !x.drive).length,
    unknownPossession: unique.filter((x) => !x.possession).length,
  };
  const warnings = Object.entries(relationships)
    .filter(([, v]) => v.length)
    .map(([k]) => k);
  if (counts.unknownDrive) warnings.push("UNKNOWN drive");
  if (counts.unknownPossession) warnings.push("UNKNOWN possession");
  const incompatible = distinct(frames.map((f) => f.version)).length > 1;
  const blocked =
    distinct(frames.map((f) => f.focus)).length > 1 ||
    invalid ||
    unknown ||
    incompatible ||
    incomplete;
  const raw = blocked ? null : summary(rows),
    adjusted = blocked ? null : summary(unique);
  const status =
    invalid || distinct(frames.map((f) => f.focus)).length > 1
      ? "UNASSESSABLE"
      : unknown
        ? "INSUFFICIENT_IDENTITY"
        : incompatible
          ? "INCOMPATIBLE_EVIDENCE_VERSION"
          : !adjusted
            ? "INSUFFICIENT_COVERAGE"
            : removed.length ||
                relationships.games.length ||
                counts.targets.length < frames.length
              ? "DEPENDENT_EVIDENCE"
              : counts.targets.length < 2 || counts.games.length < 2
                ? "INSUFFICIENT_COVERAGE"
                : warnings.length
                  ? "QUALIFIED_WITH_DEPENDENCY_WARNING"
                  : "QUALIFIED_FOR_RESEARCH_COMPARISON";
  const report = {
    policy: qualificationPolicy,
    scope: "Synthetic pressure research only",
    from,
    asOf,
    status,
    counts,
    warnings,
    relationships,
    excluded,
    removed,
    removalReason:
      "Repeated canonical prior game + play; conflicting records invalidate adjustment",
    frames: frames.map(({ links, ...f }) => f),
    included: rows.map((row, i) => ({ ref: refs[i], row })),
    raw,
    adjusted,
    drive: adjusted ? summary(unique, "drive") : null,
    possession: adjusted ? summary(unique, "possession") : null,
    opponent: adjusted ? summary(unique, "rival") : null,
  };
  return { ...report, fingerprint: await fingerprint(report) };
}
