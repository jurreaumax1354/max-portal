import { refundPosition } from "./refunds";
import { reconcileLineage, type EvidenceCase } from "./revenue-lineage";

export type PaymentEvidence = {
  eventId: string;
  at: number;
  sessionId: string;
  orderId: string;
  currency: string;
  amount: number;
  state:
    | "pending"
    | "authorized"
    | "captured"
    | "cancelled"
    | "failed"
    | "refunded"
    | "disputed"
    | "reversed"
    | "dispute-closed"
    | "dispute-reinstated";
  captureId?: string;
  refunded?: number;
  disputeId?: string;
  disputeMinor?: number;
  disputeResolution?: "won" | "lost" | "warning_closed";
};

// One dedicated order per report. Never turn event counts into money.
export function paymentReport(
  input: EvidenceCase,
  sessionId: string,
  events: readonly PaymentEvidence[],
) {
  const { order } = input;
  const issues = new Set<string>();
  const seen = new Map<string, PaymentEvidence>();
  const captures = new Set<string>();
  const refunds = new Set<number>();
  const timeline = new Map<number, { min: number; max: number }>();
  const disputes = new Map<string, Set<PaymentEvidence["state"]>>();
  for (const e of events) {
    const prior = seen.get(e.eventId);
    if (prior) {
      const equal = Object.keys({ ...prior, ...e }).every(
        (k) =>
          prior[k as keyof PaymentEvidence] === e[k as keyof PaymentEvidence],
      );
      issues.add(equal ? "Duplicate event" : "Conflicting event");
      continue;
    }
    seen.set(e.eventId, e);
    if (
      !e.eventId ||
      !sessionId ||
      e.orderId !== order.orderId ||
      e.sessionId !== sessionId ||
      e.amount !== order.priceMinor ||
      e.currency !== order.currency
    )
      issues.add("Order or payment mismatch");
    if (
      !Number.isSafeInteger(e.at) ||
      e.at < order.acceptedAt ||
      e.at > input.asOf
    )
      issues.add("Outside reporting window");
    if (e.state === "captured" && e.refunded !== undefined)
      issues.add("Unexpected refund fields");
    if (e.state === "captured" || e.state === "refunded") {
      if (!e.captureId) issues.add("Missing capture reference");
      else captures.add(e.captureId);
      if (e.state === "refunded") {
        try {
          if (!e.refunded) throw Error();
          refundPosition(order.priceMinor, e.refunded);
          refunds.add(e.refunded);
          const group = timeline.get(e.at) ?? {
            min: e.refunded,
            max: e.refunded,
          };
          timeline.set(e.at, {
            min: Math.min(group.min, e.refunded),
            max: Math.max(group.max, e.refunded),
          });
        } catch {
          issues.add("Invalid refund snapshot");
        }
        issues.add("Refund requires net reconciliation");
      }
    } else {
      issues.add("Review " + e.state);
      if (
        [
          "disputed",
          "reversed",
          "dispute-closed",
          "dispute-reinstated",
        ].includes(e.state)
      ) {
        if (
          !e.captureId ||
          !e.disputeId ||
          !Number.isSafeInteger(e.disputeMinor) ||
          e.disputeMinor! < 1 ||
          e.disputeMinor! > order.priceMinor
        ) {
          issues.add("Missing or invalid dispute evidence");
        } else {
          captures.add(e.captureId);
          const caseStates = disputes.get(e.disputeId) ?? new Set();
          caseStates.add(e.state);
          disputes.set(e.disputeId, caseStates);
        }
      }
    }
  }
  let priorMax = 0;
  for (const [, span] of [...timeline].sort(([a], [b]) => a - b)) {
    if (span.min < priorMax) issues.add("Refund evidence regressed");
    priorMax = Math.max(priorMax, span.max);
  }
  for (const states of disputes.values()) {
    if (!states.has("disputed"))
      issues.add("Missing dispute creation evidence");
  }
  if (!events.length) issues.add("Missing provider event");
  if (captures.size > 1) issues.add("Conflicting captures");
  if (!captures.size && order.status === "paid" && order.priceMinor > 0)
    issues.add("Missing capture");
  const notifications = [...seen.values()].filter(
    (e) => e.state === "captured",
  );
  if (notifications.length > 1) issues.add("Multiple capture notifications");
  const capture = notifications[0];
  if (capture && order.status !== "paid")
    issues.add("Capture and order state differ");
  // A held event cannot validate downstream receipts. Keep any supplied
  // settlement, payout and bank records visible for investigation.
  const receipts = input.receipts.filter((r) => r.kind !== "capture");
  const originals = input.receipts.filter((r) => r.kind === "capture");
  if (
    capture &&
    originals.some(
      (r) =>
        r.id !== capture.captureId ||
        r.orderId !== capture.orderId ||
        r.currency !== capture.currency ||
        r.minor !== capture.amount ||
        r.parentId !== order.orderId ||
        r.source !== "Processor",
    )
  )
    issues.add("Conflicting capture record");
  if (originals.length > 1) issues.add("Multiple capture records");
  if (capture?.captureId && !issues.size)
    receipts.unshift({
      id: capture.captureId,
      kind: "capture",
      source: "Processor",
      at: capture.at,
      orderId: capture.orderId,
      parentId: capture.orderId,
      currency: capture.currency,
      minor: capture.amount,
    });
  const lineage = reconcileLineage({ ...input, receipts });
  return {
    lineage,
    issues: [...issues].sort(),
    refundedMinor:
      refunds.size === 1 && issues.size === 1 ? [...refunds][0] : null,
  };
}
