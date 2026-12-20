import { reconcileAmounts, type Movement } from "./finance";

type Order = Parameters<typeof reconcileAmounts>[0];
type Provider = Parameters<typeof reconcileAmounts>[2];
type Position = ReturnType<typeof reconcileAmounts>;
type Exception = {
  reference: string;
  category: string;
  observed: string;
  expected: string;
  priority: "Finance review" | "Evidence review";
  status: "OPEN" | "RESOLVED_IN_FIXTURE" | "NOT_ASSESSABLE";
  explanation: string;
};

const issues: Record<string, [string, string]> = {
  "Missing capture": ["payment-reference", "A capture tied to the order"],
  "Missing provider refund evidence": [
    "provider-evidence",
    "Provider capture and refund evidence",
  ],
  "Provider refund discrepancy": [
    "payment-reference",
    "Matching provider capture, order, currency and amounts",
  ],
  "Settlement mismatch": [
    "reconciliation-difference",
    "Settlement equal to the calculated net",
  ],
  "Missing provider settlement": [
    "settlement-evidence",
    "A matching settlement record",
  ],
  "Unmatched payout": [
    "settlement-correlation",
    "Payout linked to the matching settlement and amount",
  ],
  "Payout in transit": ["bank-evidence", "Bank receipt linked to the payout"],
  "Missing payout": ["settlement-evidence", "Provider payout evidence"],
  "Bank mismatch": [
    "reconciliation-difference",
    "Bank receipt matching the payout reference and amount",
  ],
};

export function revenueExceptions(
  reference: string,
  order?: Order,
  movements: readonly Movement[] = [],
  provider?: Provider,
  reconciled?: Position,
) {
  const entries: Exception[] = [];
  function add(
    category: string,
    ref: string,
    observed: string,
    expected: string,
    explanation: string,
    status: Exception["status"] = "OPEN",
  ) {
    entries.push({
      reference: ref,
      category,
      observed,
      expected,
      status,
      explanation,
      priority: status === "OPEN" ? "Finance review" : "Evidence review",
    });
  }
  if (!order) {
    for (const movement of movements)
      add(
        "order-correlation",
        movement.id,
        `Event names ${movement.orderId}`,
        "Corresponding order evidence",
        "The fixture supplied an event without an order.",
      );
    if (provider)
      add(
        "order-correlation",
        provider.captureId,
        `Provider evidence names ${provider.orderId}`,
        "Corresponding order evidence",
        "The fixture supplied provider evidence without an order.",
      );
    if (!movements.length && !provider)
      add(
        "financial-evidence",
        reference,
        "No financial journey selected",
        "An order with supplied financial evidence",
        "No financial reconciliation was attempted.",
        "NOT_ASSESSABLE",
      );
  } else {
    const prior = new Map<string, Movement>();
    for (const row of movements) {
      const conflicting =
        row.orderId !== order.orderId || row.currency !== order.currency;
      if (conflicting)
        add(
          row.kind === "settlement"
            ? "settlement-correlation"
            : "order-correlation",
          row.id,
          `${row.orderId} / ${row.currency}`,
          `${order.orderId} / ${order.currency}`,
          "Event and order evidence do not match.",
        );
      const earlier = prior.get(row.id);
      if (earlier) {
        const identical =
          Object.keys({ ...earlier, ...row })
            .filter((key) => key !== "approval")
            .every(
              (key) =>
                earlier[key as keyof Movement] === row[key as keyof Movement],
            ) &&
          earlier.approval?.id === row.approval?.id &&
          earlier.approval?.reviewer === row.approval?.reviewer;
        add(
          "event-reference",
          row.id,
          identical
            ? "Identical event replay"
            : "Conflicting event contents for the same ID",
          "One evidence record per ID",
          identical
            ? "The reconciliation model counts an identical event once."
            : "Conflicting evidence cannot be reconciled.",
          identical && !conflicting ? "RESOLVED_IN_FIXTURE" : "OPEN",
        );
      }
      if (
        (row.kind === "refund" || row.kind === "adjustment") &&
        (!row.approval?.id.trim() ||
          !row.approval.reviewer.trim() ||
          row.approval.reviewer.trim() === row.actor.trim())
      )
        add(
          "approval-evidence",
          row.id,
          "Independent approval missing or invalid",
          "Approval ID and an independent reviewer",
          "The reconciliation model requires approval evidence for refunds and adjustments.",
        );
      if (
        row.kind === "adjustment" &&
        (!row.reason?.trim() ||
          !row.corrects ||
          prior.get(row.corrects)?.kind !== "fee")
      )
        add(
          "adjustment-evidence",
          row.id,
          "Missing reason or earlier fee reference",
          "Correction reason and earlier fee ID",
          "A correction must reference the evidence it changes.",
        );
      if (!earlier) prior.set(row.id, row);
    }
    for (const row of prior.values()) {
      if (
        row.kind === "settlement" &&
        ![...prior.values()].some(
          (event) =>
            event.kind === "capture" &&
            event.orderId === row.orderId &&
            event.currency === row.currency,
        )
      )
        add(
          "settlement-correlation",
          row.id,
          "Settlement has no corresponding capture in the fixture",
          "Capture for the same order and currency",
          "The settlement cannot establish a linked payment.",
        );
    }
    try {
      const result = reconciled ?? reconcileAmounts(order, movements, provider);
      for (const issue of result.issues) {
        const [category, expected] = issues[issue] ?? [
          "financial-evidence",
          "Consistent reconciliation evidence",
        ];
        const difference =
          issue === "Bank mismatch" && result.discrepancy !== null
            ? ` Calculated net minus bank receipt: ${result.discrepancy} ${order.currency} minor units.`
            : "";
        add(
          category,
          order.orderId,
          issue,
          expected,
          `The reconciliation model held this fixture.${difference}`,
        );
      }
    } catch (error) {
      add(
        "financial-evidence",
        order.orderId,
        error instanceof Error ? error.message : "Invalid financial evidence",
        "A valid, correlated set of synthetic movements",
        "The model rejected the fixture; no financial comparison was made.",
      );
    }
  }
  const breakdown: Record<string, number> = {};
  for (const entry of entries)
    breakdown[entry.category] = (breakdown[entry.category] ?? 0) + 1;
  return { count: entries.length, breakdown, entries };
}
