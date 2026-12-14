import { type Action, type Cut, type Segment, unique } from "./evidence.js";
import { coherenceIndex, type SicmDimensions } from "../sicm.js";
import { dimensions, type Dimension } from "../sicm-research.js";
import { impact } from "../nfl-qualification.js";
import { fingerprint } from "../nfl-comparison.js";
type Measure = (
  x: Action,
  turnover: boolean | null,
) => boolean | null | "outside";
const nfl: Record<string, Measure> = {
  pressure: (x) => (x.kind === "pass" ? x.pressure : "outside"),
  rushConversion: (x) =>
    x.kind !== "run"
      ? "outside"
      : x.yards === null || x.distance === null
        ? null
        : x.yards >= x.distance,
  explosive: (x) => (x.yards === null ? null : x.yards >= 20),
  turnover: (_, v) => v,
};
const nba: Record<string, Measure> = {
  rim: (x) => (x.kind === "rim" ? x.made : "outside"),
  perimeter: (x) => (x.kind === "three" ? x.made : "outside"),
  transition: (x) => x.transition,
  secondChance: (x) => x.rebound,
  foul: (x) => x.foul,
  turnover: (_, v) => v,
};
function measure(c: Cut, name: string, fn: Measure) {
  const rows = c.included.flatMap(({ packet: p, ref }) =>
    p.segments.flatMap((s) =>
      [s.attack, s.faced].map((x, i) => ({
        ref,
        game: p.game,
        rival: p.rival,
        segment: s.id,
        cluster: p.sport === "NFL" ? s.drive : s.possession,
        unit: (p.team === c.game.home.id ? 0 : 2) + i,
        context:
          !x.zone ||
          (p.sport === "NFL" && (x.down === null || x.distance === null))
            ? null
            : JSON.stringify([
                s.state,
                x.zone,
                ...(p.sport === "NFL" ? [x.down, x.distance] : []),
              ]),
        value: fn(x, i ? s.opponentTurnover : s.turnover),
      })),
    ),
  );
  function pool(xs: typeof rows, clustered = false) {
    const eligible = xs.filter((x) => typeof x.value === "boolean"),
      counts = [0, 1, 2, 3].map(
        (i) => eligible.filter((x) => x.unit === i).length,
      );
    const cells = unique(eligible.map((x) => x.context))
      .filter((x) => x !== null)
      .map((context) => {
        const units = counts.map((_, i) => {
          const g = eligible.filter(
            (x) => x.context === context && x.unit === i,
          );
          return clustered
            ? unique(g.map((x) => JSON.stringify([x.game, x.cluster]))).map(
                (k) => {
                  const a = g.filter(
                    (x) => JSON.stringify([x.game, x.cluster]) === k,
                  );
                  return a.filter((x) => x.value).length / a.length;
                },
              )
            : g.map((x) => Number(x.value));
        });
        return {
          context,
          weight: Math.min(...units.map((g) => g.length)),
          rates: units.map((g) =>
            g.length ? g.reduce((a, b) => a + b, 0) / g.length : null,
          ),
        };
      });
    const support = cells.reduce((n, x) => n + x.weight, 0),
      missing = xs.filter(
        (x) =>
          x.value === null ||
          (x.value !== "outside" && (!x.context || (clustered && !x.cluster))),
      );
    const rates =
      support && !missing.length
        ? counts.map(
            (_, i) =>
              cells.reduce((n, x) => n + x.weight * (x.rates[i] ?? 0), 0) /
              support,
          )
        : null;
    const inverted = ["pressure", "turnover", "foul"].includes(name) ? -1 : 1;
    const gaps = rates
      ? [(rates[0] - rates[2]) * inverted, (rates[3] - rates[1]) * inverted]
      : null;
    return {
      counts,
      cells,
      support,
      missing,
      rates,
      gaps,
      advantage: !gaps
        ? "WITHHELD"
        : gaps.every((x) => x > 1e-12)
          ? c.game.home.id
          : gaps.every((x) => x < -1e-12)
            ? c.game.away.id
            : "MIXED",
    };
  }
  const pooled = pool(rows),
    clustered = pool(rows, true);
  const omit = (field: "game" | "rival") =>
    unique(rows.map((x) => x[field])).map((id) => {
      const after = pool(rows.filter((x) => x[field] !== id));
      return {
        id,
        after,
        effect: impact(pooled.gaps?.[0] ?? null, after.gaps?.[0] ?? null),
      };
    });
  return {
    name,
    pooled,
    clustered,
    withoutGame: omit("game"),
    withoutOpponent: omit("rival"),
    rows,
  };
}
export async function geometry(c: Cut) {
  const rivals = unique(c.included.map((x) => x.packet.rival)).map((rival) => ({
    rival,
    games: c.included
      .filter((x) => x.packet.rival === rival)
      .map((x) => x.packet.game),
  }));
  const body = {
    version: "segment-matching-v1",
    source: c.digest,
    rivals,
    dependency: rivals.some((x) => x.games.length > 1),
    metrics: Object.entries(c.game.sport === "NFL" ? nfl : nba).map(
      ([name, fn]) => measure(c, name, fn),
    ),
  };
  return { ...body, id: await fingerprint(body) };
}
export type Geometry = Awaited<ReturnType<typeof geometry>>;
export async function panel(c: Cut, g: Geometry, team: string) {
  if (g.source !== c.digest || ![c.game.home.id, c.game.away.id].includes(team))
    throw Error("Assessment source mismatch");
  const packets = c.included
      .filter((x) => x.packet.team === team)
      .sort((a, b) => b.packet.ended.localeCompare(a.packet.ended)),
    last = packets[0];
  const sport = c.game.sport,
    plays = last?.packet.segments ?? [];
  const signal: Record<Dimension, (s: Segment) => boolean | null> = {
    TI: (s) => s.plan,
    PS: (s) =>
      sport === "NFL"
        ? s.attack.kind === "run"
          ? (nfl.rushConversion(s.attack, s.turnover) as boolean | null)
          : s.attack.pressure === null || s.turnover === null
            ? null
            : !s.attack.pressure && !s.turnover
        : s.attack.made,
    FR: (s) => s.turnover,
    MG: (s) =>
      g.metrics.find((m) => m.name === (sport === "NFL" ? "explosive" : "rim"))
        ?.pooled.rates
        ? s.points > s.allowed
        : null,
    CP: (s) => s.points === 0 && s.allowed > 0,
    CSP: (s) =>
      s.turnover === null ? null : !s.turnover && s.points > s.allowed,
  };
  const facts = dimensions.map((key) => {
    const sample = [1, 2, 3, 4].map((period) => {
      const matches = plays.filter((x) => x.period === period);
      return matches.length === 1 ? signal[key](matches[0]) : null;
    });
    return {
      key,
      sample,
      score: sample.every((v) => typeof v === "boolean")
        ? 1 + sample.filter(Boolean).length
        : null,
    };
  });
  const scores = Object.fromEntries(
    facts.map((x) => [x.key, x.score]),
  ) as SicmDimensions;
  const body = {
    version: `${sport}-segment-proxies-v1`,
    team,
    source: c.digest,
    geometry: g.id,
    cutoff: c.cutoff,
    packet: last?.ref ?? null,
    segments: plays.map((x) => x.id),
    facts,
    ci: coherenceIndex(scores),
    limitation:
      "Four synthetic period probes. CP is a scoreless loss-of-ground count, not a probability. No calibration.",
  };
  return { ...body, id: await fingerprint(body) };
}
