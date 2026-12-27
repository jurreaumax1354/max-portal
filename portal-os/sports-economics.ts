import type { PaperState } from "../icvs/sports-paper";

// Per-run synthetic points only. Reversed fills still consume processing capacity.
export function paperEconomics({
  positions,
  orders,
  fees,
  subscriptions,
  costs,
}: PaperState) {
  const revenue = fees + subscriptions;
  const matched = positions.reduce((total, p) => total + p.units, 0);
  const offered = orders.reduce((total, o) => total + o.units, 0);
  const gross = costs ? revenue - positions.length * costs.perFill : null;
  return {
    revenue,
    matched,
    fillRate: offered ? (2 * matched) / offered : null,
    gross,
    grossMargin: gross !== null && revenue ? gross / revenue : null,
    contribution: gross !== null && costs ? gross - costs.overhead : null,
  };
}
