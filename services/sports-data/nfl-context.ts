import type { geometry } from "./nfl-geometry.js";
export const matchingPolicy = "nfl-common-context-v1";
type Sides = ReturnType<typeof geometry>;
// Fixed order: home defense, away offense, away defense, home offense.
// Both contrasts must agree; a high explosive rate favors the offense.
function contrast(rates: number[]) {
  const defense = rates[0] - rates[2],
    offense = rates[1] - rates[3];
  const direction =
    Math.min(defense, offense) > 1e-12
      ? 1
      : Math.max(defense, offense) < -1e-12
        ? -1
        : 0;
  return { rates, defense, offense, direction };
}
export function matchContexts([home, away]: Sides) {
  const units = [home.defense, home.protection, away.defense, away.protection];
  const indexes = units.map(
    (u) => new Map(u.contexts.map((c) => [c.label, c.rates])),
  );
  const labels = [...new Set(indexes.flatMap((i) => [...i.keys()]))].sort();
  return home.findings.map(({ metric, verdict }) => {
    const raw = units.map((u) => u.rates[metric]);
    const strata = labels.map((label) => {
      const cells = indexes.map((i) => i.get(label)?.[metric]);
      const reason = /unknown|\?/.test(label)
        ? "unknown context"
        : cells.some((c) => c?.coverage !== "OBSERVED")
          ? "missing comparable exposure"
          : null;
      return {
        label,
        reason,
        counts: cells.map((c) => (c ? [c.numerator, c.denominator] : null)),
      };
    });
    const shared = strata.filter((s) => !s.reason);
    const aggregate =
      verdict === "INSUFFICIENT_EXPOSURE"
        ? null
        : contrast(raw.map((r) => r.observed!));
    const matched =
      aggregate && shared.length
        ? contrast(
            units.map(
              (_, i) =>
                shared.reduce(
                  (sum, s) => sum + s.counts[i]![0] / s.counts[i]![1],
                  0,
                ) / shared.length,
            ),
          )
        : null;
    const change =
      !matched || !aggregate
        ? "INSUFFICIENT_SUPPORT"
        : !aggregate.direction
          ? "NO_RAW_ALIGNMENT"
          : !matched.direction
            ? "DISAPPEARED"
            : matched.direction !== aggregate.direction
              ? "REVERSED"
              : Math.abs(matched.defense) <
                    Math.abs(aggregate.defense) - 1e-12 &&
                  Math.abs(matched.offense) <
                    Math.abs(aggregate.offense) - 1e-12
                ? "WEAKENED"
                : "RETAINED";
    const beneficiary = !matched?.direction
      ? null
      : (matched.direction === 1) !== (metric === "explosive")
        ? home.team
        : away.team;
    return {
      metric,
      aggregate,
      matched,
      change,
      beneficiary,
      strata,
      support: shared.length,
      raw: raw.map((r) => [r.numerator, r.denominator]),
    };
  });
}
