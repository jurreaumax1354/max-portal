/** Synthetic research only. No inferred rushes, pressures, personnel or implicit negatives. */
export const policy = "nfl-exposure-v1";
export type Play = {
  id: string;
  offense: string;
  defense: string;
  possession: string | null;
  quarter: number | null;
  clock: string | null;
  down: number | null;
  distance: number | null;
  yardsToGoal: number | null;
  // [offense, defense], in the same order before and after the snap.
  before: [number, number] | null;
  after: [number, number] | null;
  type: "pass" | "run" | "kneel" | "spike" | "special" | null;
  penalty: boolean | null;
  nullified: boolean | null;
  rushOpportunity: boolean | null;
  blockOpportunity: boolean | null;
  pressure: boolean | null;
  sack: boolean | null;
  disruption: boolean | null;
  turnover: boolean | null;
  yards: number | null;
  outcome: string | null;
  formation: string | null;
  personnel: string | null;
  alignment: string | null;
  substitution: string | null;
  injury: string | null;
};
export type Packet = {
  synthetic: true;
  gameId: string;
  eventReceipt: string;
  ended: string;
  plays: Play[];
};
export const metrics = [
  "pressure",
  "sack",
  "disruption",
  "explosive",
  "turnover",
] as const;
type Metric = (typeof metrics)[number];
type Unit = "defense" | "offense";
export type Sample = {
  gameId: string;
  play: Play;
  reference: string;
  hash: string;
  observation: string;
};
const integer = (v: unknown, min: number, max: number) =>
  Number.isInteger(v) && Number(v) >= min && Number(v) <= max;
export function validatePlay(p: Play, teams: string[]) {
  if (
    !p ||
    typeof p.id !== "string" ||
    !p.id.trim() ||
    p.offense === p.defense ||
    !teams.includes(p.offense) ||
    !teams.includes(p.defense)
  )
    throw Error("Invalid play identity");
  if (
    !["pass", "run", "kneel", "spike", "special", null].includes(p.type) ||
    [
      p.penalty,
      p.nullified,
      p.rushOpportunity,
      p.blockOpportunity,
      p.pressure,
      p.sack,
      p.disruption,
      p.turnover,
    ].some((x) => x !== null && typeof x !== "boolean") ||
    [
      p.possession,
      p.outcome,
      p.formation,
      p.personnel,
      p.alignment,
      p.substitution,
      p.injury,
    ].some((x) => x !== null && typeof x !== "string") ||
    (p.quarter !== null && !integer(p.quarter, 1, Number.MAX_SAFE_INTEGER)) ||
    (p.down !== null && !integer(p.down, 1, 4)) ||
    (p.distance !== null && !integer(p.distance, 0, 100)) ||
    (p.yardsToGoal !== null && !integer(p.yardsToGoal, 0, 100)) ||
    (p.yards !== null && !integer(p.yards, -100, 100)) ||
    (p.clock !== null &&
      !(
        typeof p.clock === "string" &&
        /^(?:1[0-4]|0\d):[0-5]\d$|^15:00$/.test(p.clock)
      )) ||
    [p.before, p.after].some(
      (v) =>
        v !== null &&
        (!Array.isArray(v) ||
          v.length !== 2 ||
          v.some((x) => !integer(x, 0, Number.MAX_SAFE_INTEGER))),
    )
  )
    throw Error("Invalid normalized play");
}
function outcome(p: Play, unit: Unit, key: Metric): boolean | string {
  if (p.nullified !== false)
    return p.nullified ? "nullified" : "unknown nullification";
  if (p.penalty !== false) return p.penalty ? "penalty" : "unknown penalty";
  if (p.type !== "pass" && p.type !== "run")
    return p.type ?? "unknown play type";
  if (key === "explosive")
    return p.yards === null ? "missing yards" : p.yards >= 20;
  if (key === "turnover") return p.turnover ?? "missing turnover";
  if (p.type !== "pass") return "not a pass";
  const opportunity =
    unit === "defense" ? p.rushOpportunity : p.blockOpportunity;
  if (opportunity !== true)
    return opportunity === false ? "not an opportunity" : "unknown opportunity";
  return p[key] ?? `missing ${key}`;
}
function rate(rows: Sample[], unit: Unit, key: Metric) {
  const eligible: string[] = [],
    events: string[] = [],
    excluded: { ref: string; reason: string }[] = [];
  for (const { play, reference: ref } of rows) {
    const v = outcome(play, unit, key);
    if (typeof v === "string") excluded.push({ ref, reason: v });
    else {
      eligible.push(ref);
      if (v) events.push(ref);
    }
  }
  const n = eligible.length;
  return {
    numerator: events.length,
    denominator: n,
    observed: n ? events.length / n : null,
    eligible,
    events,
    excluded,
    coverage: !n
      ? "NO_EXPOSURE"
      : excluded.some((e) => /^(missing|unknown)/.test(e.reason))
        ? "INCOMPLETE"
        : "OBSERVED",
    sufficiency: "NOT_ESTABLISHED" as const,
  };
}
function context(p: Play) {
  const state = !p.before
    ? "unknown"
    : p.before[0] === p.before[1]
      ? "tied"
      : p.before[0] > p.before[1]
        ? "leading"
        : "trailing";
  return `down ${p.down ?? "?"}, ${p.distance ?? "?"} to go, offense ${state}`;
}
function profile(samples: Sample[], team: string, unit: Unit) {
  const rows = samples.filter((r) => r.play[unit] === team);
  const summarize = (plays: Sample[]) =>
    Object.fromEntries(metrics.map((k) => [k, rate(plays, unit, k)])) as Record<
      Metric,
      ReturnType<typeof rate>
    >;
  const groups = new Map<string, Sample[]>();
  for (const row of rows) {
    const key = context(row.play);
    const bucket = groups.get(key) ?? [];
    bucket.push(row);
    groups.set(key, bucket);
  }
  return {
    team,
    unit,
    plays: rows.length,
    rates: summarize(rows),
    contexts: [...groups].map(([label, plays]) => ({
      label,
      rates: summarize(plays),
    })),
  };
}
export function geometry(samples: Sample[], home: string, away: string) {
  const pair = (team: string, opponent: string) => ({
    team,
    opponent,
    defense: profile(samples, team, "defense"),
    protection: profile(samples, opponent, "offense"),
  });
  const pairs = [pair(home, away), pair(away, home)];
  return pairs.map((side, i) => {
    const reverse = pairs[1 - i];
    const findings = metrics.map((metric) => {
      const [d, o, rd, ro] = [
        side.defense,
        side.protection,
        reverse.defense,
        reverse.protection,
      ].map((u) => u.rates[metric]);
      // Explosives favor the offense: production and concessions must both be higher.
      const verdict = [d, o, rd, ro].some((x) => x.coverage !== "OBSERVED")
        ? "INSUFFICIENT_EXPOSURE"
        : d.observed! > rd.observed! && o.observed! > ro.observed!
          ? "ALIGNED_HIGHER"
          : d.observed! < rd.observed! && o.observed! < ro.observed!
            ? "ALIGNED_LOWER"
            : "MIXED_OR_EQUAL";
      const beneficiary =
        verdict === "ALIGNED_HIGHER"
          ? metric === "explosive"
            ? side.opponent
            : side.team
          : null;
      const describe = (r: ReturnType<typeof rate>) =>
        r.denominator ? `${r.numerator}/${r.denominator}` : "unavailable";
      return {
        metric,
        verdict,
        beneficiary,
        explanation: `${side.team} defense ${describe(d)} vs ${side.opponent} offense ${describe(o)}; reverse ${describe(rd)} and ${describe(ro)}. ${beneficiary ? `Both observed rates are higher, favoring ${beneficiary} on this measure only.` : verdict === "INSUFFICIENT_EXPOSURE" ? "Missing exposure or classification; comparison withheld." : "No aligned higher rates in this direction."}`,
      };
    });
    return { ...side, findings };
  });
}
