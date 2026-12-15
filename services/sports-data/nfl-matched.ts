import { metrics, type geometry } from "./nfl-geometry.js";

export const matchingPolicy = "nfl-common-support-v1";
type Sides = ReturnType<typeof geometry>;
// Always compare both directions together. Entries are defense, opposing
// offense, reverse defense, reverse offense, in that order.
function direction(values: number[]) {
  const [d, o, rd, ro] = values;
  const defense = d - rd,
    offense = o - ro;
  // Suppress rounding dust when equivalent fractions sum in different orders.
  const sign = (x: number) => (Math.abs(x) < 1e-12 ? 0 : Math.sign(x));
  const aligned = sign(defense) === sign(offense) ? sign(defense) : 0;
  return { values, defense, offense, aligned };
}
export function matchGeometry(sides: Sides) {
  const [home, away] = sides;
  const profiles = [
    home.defense,
    home.protection,
    away.defense,
    away.protection,
  ];
  const groups = profiles.map(
    (p) => new Map(p.contexts.map((c) => [c.label, c.rates])),
  );
  const labels = [...new Set(groups.flatMap((g) => [...g.keys()]))].sort();
  return metrics.map((metric, i) => {
    const totals = profiles.map((p) => p.rates[metric]);
    const strata = labels.map((label) => {
      const cells = groups.map((g) => g.get(label)?.[metric]);
      const exposures = cells.map((c) => c?.denominator ?? 0);
      const unknown = label.includes("?") || label.includes("unknown");
      return {
        label,
        exposures,
        events: cells.map((c) => c?.numerator ?? 0),
        unknown,
        weight: unknown ? 0 : Math.min(...exposures),
      };
    });
    const support = strata.reduce((n, c) => n + c.weight, 0);
    const withheld =
      home.findings[i].verdict === "INSUFFICIENT_EXPOSURE" ||
      away.findings[i].verdict === "INSUFFICIENT_EXPOSURE";
    const raw = withheld ? null : direction(totals.map((t) => t.observed!));
    const reason = withheld
      ? "Missing exposure, unresolved evidence or unsupported quality"
      : strata.some((c) => c.unknown && c.exposures.some(Boolean))
        ? "Unknown eligible context"
        : !support
          ? "No four-way common support"
          : null;
    const matched = reason
      ? null
      : direction(
          profiles.map(
            (_, j) =>
              strata.reduce(
                (sum, c) =>
                  c.weight
                    ? sum + (c.weight * c.events[j]) / c.exposures[j]
                    : sum,
                0,
              ) / support,
          ),
        );
    const change =
      !matched || !raw
        ? "INSUFFICIENT"
        : !raw.aligned
          ? matched.aligned
            ? "EMERGED"
            : "MIXED_OR_EQUAL"
          : !matched.aligned
            ? "DISAPPEARED"
            : matched.aligned !== raw.aligned
              ? "REVERSED"
              : Math.abs(matched.defense) + 1e-12 < Math.abs(raw.defense) &&
                  Math.abs(matched.offense) + 1e-12 < Math.abs(raw.offense)
                ? "WEAKER"
                : "REMAINS";
    const side =
      matched?.aligned === 1 ? home : matched?.aligned === -1 ? away : null;
    const beneficiary = side
      ? metric === "explosive"
        ? side.opponent
        : side.team
      : null;
    return {
      metric,
      raw,
      matched,
      change,
      beneficiary,
      reason,
      strata,
      support,
      sufficiency: "NOT_ESTABLISHED" as const,
    };
  });
}
