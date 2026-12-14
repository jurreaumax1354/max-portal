import { geometry, metrics, type Sample } from "./nfl-geometry.js";
import { matchGeometry } from "./nfl-matched.js";

export const historyPolicy = "nfl-history-v1";
type Metric = (typeof metrics)[number];
type Cells = ReturnType<typeof matchGeometry>[number]["strata"];
export type GameMeasure = {
  game: string;
  opponent: string;
  focal: string;
  dossierId: string;
  cutoff: string;
  packets: string[];
  metric: Metric;
  reason: string | null;
  strata: Cells;
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const units = [0, 1, 2, 3];
const sign = (n: number) => (Math.abs(n) < 1e-12 ? 0 : Math.sign(n));
// Focal defense, opposing offense, opposing defense, focal offense.
function contrast(values: number[], metric: Metric) {
  const defense = values[0] - values[2],
    offense = values[1] - values[3];
  const direction =
    sign(defense) === sign(offense)
      ? sign(defense) * (metric === "explosive" ? -1 : 1)
      : 0;
  return { values, defense, offense, direction: direction || 0 };
}
function summarize(rows: GameMeasure[], restrict?: string[]) {
  const metric = rows[0].metric;
  const labels =
    restrict ??
    [
      ...new Set(
        rows.flatMap((r) =>
          r.strata.filter((s) => s.weight > 0).map((s) => s.label),
        ),
      ),
    ]
      .sort()
      .filter((l) =>
        rows.every((r) => r.strata.some((s) => s.label === l && s.weight > 0)),
      );
  const all = rows
    .flatMap((r) => r.strata)
    .filter((c) => !restrict || restrict.includes(c.label));
  const exposures = units.map((j) => sum(all.map((s) => s.exposures[j])));
  const events = units.map((j) => sum(all.map((s) => s.events[j])));
  const valid = rows.every((r) => !r.reason);
  const pooled =
    valid && exposures.every(Boolean)
      ? contrast(
          events.map((e, j) => e / exposures[j]),
          metric,
        )
      : null;
  const cells = all.filter((c) => labels.includes(c.label) && c.weight > 0);
  const support = sum(cells.map((c) => c.weight));
  const matched =
    valid && support
      ? contrast(
          units.map(
            (j) =>
              sum(cells.map((c) => (c.weight * c.events[j]) / c.exposures[j])) /
              support,
          ),
          metric,
        )
      : null;
  return {
    games: rows.map((r) => r.game),
    opponents: [...new Set(rows.map((r) => r.opponent))],
    labels,
    exposures,
    events,
    support,
    unmatched: exposures.map((n) => n - support),
    pooled,
    matched,
  };
}
function groups(rows: GameMeasure[]) {
  return [...new Set(rows.map((r) => r.opponent))].map((opponent) => ({
    opponent,
    ...summarize(rows.filter((r) => r.opponent === opponent)),
  }));
}
export function history(input: GameMeasure[]) {
  if (!input.length || input.length > 12)
    throw RangeError("Expected 1–12 game records");
  const rows = [...input].sort((a, b) =>
    a.game < b.game ? -1 : a.game > b.game ? 1 : 0,
  );
  const { metric, focal } = rows[0];
  const seen = new Set<string>();
  const packets = new Set<string>();
  for (const r of rows) {
    if (
      !r.game ||
      !r.opponent ||
      !focal ||
      r.focal !== focal ||
      r.opponent === focal ||
      r.metric !== metric ||
      seen.has(r.game)
    )
      throw Error("Duplicate or conflicting game identity");
    seen.add(r.game);
    for (const id of r.packets) {
      if (packets.has(id)) throw Error("Repeated prior game");
      packets.add(id);
    }
  }
  const aggregate = summarize(rows);
  const perGame = rows.map((r) => ({ ...r, ...summarize([r]) }));
  const average = (key: "pooled" | "matched") =>
    perGame.every((g) => g[key])
      ? contrast(
          units.map(
            (j) => sum(perGame.map((g) => g[key]!.values[j])) / rows.length,
          ),
          metric,
        )
      : null;
  const equalGame = average("matched"),
    equalRaw = average("pooled");
  const byOpponent = groups(rows);
  const contexts = aggregate.labels.map((label) => ({
    label,
    ...summarize(rows, [label]),
  }));
  const supported = aggregate.matched && byOpponent.length >= 2;
  const leaveOneOut =
    rows.length < 2
      ? []
      : rows.map((r) => {
          const remaining = summarize(rows.filter((x) => x.game !== r.game));
          const outcome =
            remaining.opponents.length >= 2 ? remaining.matched : null;
          const delta =
            outcome && aggregate.matched
              ? {
                  defense: outcome.defense - aggregate.matched.defense,
                  offense: outcome.offense - aggregate.matched.offense,
                }
              : null;
          return {
            removed: r.game,
            remaining,
            delta,
            status: !delta
              ? "INSUFFICIENT_SUPPORT"
              : outcome!.direction !== aggregate.matched!.direction
                ? "DIRECTION_CHANGED"
                : "SAME_DIRECTION",
          };
        });
  const varies = (xs: (ReturnType<typeof contrast> | null)[]) =>
    new Set(xs.map((x) => x?.direction)).size > 1;
  const opponentDependent =
    !!supported &&
    varies(byOpponent.map((x) => x.matched)) &&
    byOpponent.every(
      (o) =>
        !varies(
          perGame
            .filter((g) => g.opponent === o.opponent)
            .map((g) => g.matched),
        ),
    );
  const contextDependent =
    !!supported &&
    (varies(contexts.map((c) => c.matched)) ||
      varies([aggregate.pooled, aggregate.matched]) ||
      perGame.some(
        (g) =>
          varies([g.pooled, g.matched]) ||
          varies(
            g.strata
              .filter((s) => s.weight > 0)
              .map((s) =>
                contrast(
                  s.events.map((n, j) => n / s.exposures[j]),
                  metric,
                ),
              ),
          ),
      ));
  const unstable =
    varies(perGame.map((g) => g.matched)) ||
    varies([aggregate.matched, equalGame]) ||
    leaveOneOut.some((x) => x.status === "DIRECTION_CHANGED");
  const classification = !supported
    ? "INSUFFICIENT_MULTI_GAME_SUPPORT"
    : opponentDependent && contextDependent
      ? "MIXED_OR_UNSTABLE"
      : opponentDependent
        ? "OPPONENT_DEPENDENT"
        : contextDependent
          ? "CONTEXT_DEPENDENT"
          : unstable || !aggregate.matched?.direction
            ? "MIXED_OR_UNSTABLE"
            : leaveOneOut.some((x) => !x.delta)
              ? "INSUFFICIENT_MULTI_GAME_SUPPORT"
              : "ROBUST_ACROSS_GAMES";
  return {
    policy: historyPolicy,
    focal,
    metric,
    classification,
    opponentDependent,
    contextDependent,
    unstable,
    aggregate,
    equalGame,
    equalRaw,
    perGame,
    byOpponent,
    contexts,
    leaveOneOut,
  };
}

/** Synthetic deletion experiment only. Unknown observations still go through WP013. */
export function deletionSensitivity(
  samples: Sample[],
  home: string,
  away: string,
  metric: Metric,
  mask: string[],
) {
  const removed = new Set(mask);
  const kept = samples.filter((s) => !removed.has(s.reference));
  if (
    !mask.length ||
    removed.size !== mask.length ||
    samples.length - kept.length !== mask.length
  )
    throw Error("Invalid deletion mask");
  const compare = (rows: Sample[]) =>
    matchGeometry(geometry(rows, home, away)).find((c) => c.metric === metric)!;
  const before = compare(samples),
    after = compare(kept);
  const a = before.matched,
    b = after.matched;
  const effect =
    !a?.aligned || !b
      ? "UNASSESSABLE"
      : !b.aligned
        ? "DISAPPEARED"
        : a.aligned !== b.aligned
          ? "REVERSED"
          : Math.abs(b.defense) < Math.abs(a.defense) &&
              Math.abs(b.offense) < Math.abs(a.offense)
            ? "WEAKER"
            : "REMAINS";
  return {
    assumption: "Omit only the listed synthetic observations; no imputation.",
    mask,
    before,
    after,
    effect,
  };
}
