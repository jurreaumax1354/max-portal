import { reconcileAmounts, type Movement } from "./finance";
import { reviewRefunds } from "./refunds";

// A single capture and dedicated payout per lab order, as in finance.ts.
// No external authenticity or production classification may be asserted here.
type Kind =
  | Movement["kind"]
  | "reserve"
  | "failed"
  | "snapshot"
  | "approval"
  | "delivery"
  | "duty";
export interface Fact {
  id: string;
  orderId: string;
  basis: "synthetic" | "test";
  verification: "unverified" | "local";
  source: string;
  correlation: string;
  currency: string;
  kind: Kind;
  minor: number;
  reference?: string;
  reason?: string;
  proposal?: string;
  expires?: number;
}
export interface Entry {
  event: Fact;
  actor: string;
  authority: "Governor";
  recordedAt: number;
  review?: { id: string; actor: string };
}
export function requireFact(valid: unknown): asserts valid {
  if (!valid) throw new Error("Invalid financial evidence");
}
const identifier = (v: unknown) =>
  typeof v === "string" && /^[A-Za-z0-9_.:-]{1,120}$/.test(v);
export function validateFact(f: Fact) {
  requireFact([f.id, f.orderId, f.correlation, f.source].every(identifier));
  requireFact(typeof f.currency === "string" && /^[A-Z]{3}$/.test(f.currency));
  requireFact(f.basis === "test" || f.basis === "synthetic");
  requireFact(f.verification === "unverified" || f.verification === "local");
  requireFact(Number.isSafeInteger(f.minor));
  if (f.kind !== "capture") requireFact(identifier(f.reference));
  if (f.kind === "approval") {
    requireFact(
      typeof f.proposal === "string" && /^[a-f0-9]{64}$/.test(f.proposal),
    );
    requireFact(Number.isSafeInteger(f.expires));
  }
  if (f.kind === "adjustment" || f.kind === "delivery" || f.kind === "duty")
    requireFact(
      typeof f.reason === "string" && f.reason.trim() && f.reason.length <= 200,
    );
  switch (f.kind) {
    case "duty":
    case "delivery":
    case "approval":
      requireFact(f.minor === 0);
      break;
    case "snapshot":
      requireFact(f.minor >= 0);
      break;
    case "adjustment":
      requireFact(f.minor !== 0);
      break;
    case "reserve":
    case "failed":
    case "capture":
    case "refund":
    case "fee":
    case "settlement":
    case "payout":
    case "bank":
      requireFact(f.minor > 0);
      break;
    default:
      throw new Error("Unknown evidence kind");
  }
}

export function position(entries: Entry[]) {
  const first = entries[0].event;
  const movements: Movement[] = [];
  const attempts: Parameters<typeof reviewRefunds>[2][number][] = [];
  const references = new Map<string, Fact>();
  let capture: Fact | undefined;
  let snapshot: Fact | undefined;
  let quarantined = 0;
  for (const { event: f, actor, review } of entries) {
    validateFact(f);
    requireFact(
      f.orderId === first.orderId &&
        f.currency === first.currency &&
        f.basis === first.basis,
    );
    if (f.verification === "unverified") {
      quarantined++;
      continue;
    }
    if (f.kind === "approval") continue;
    const target = references.get(f.reference ?? "");
    if (f.kind === "capture") {
      requireFact(!capture);
      capture = f;
    } else {
      requireFact(capture && target);
    }
    requireFact(capture);
    references.set(f.id, f);
    switch (f.kind) {
      case "reserve":
      case "fee":
      case "settlement":
      case "snapshot":
      case "delivery":
      case "duty":
        requireFact(target === capture);
        break;
      case "adjustment":
        requireFact(target?.kind === "fee");
        break;
      case "payout":
        requireFact(target?.kind === "settlement");
        break;
      case "bank":
        requireFact(target?.kind === "payout");
        break;
      case "failed":
      case "refund":
        requireFact(target?.kind === "reserve" && target.minor === f.minor);
        requireFact(
          !attempts.some(
            (a) => a.requestId === target.id && a.state !== "pending",
          ),
        );
        break;
    }
    if (f.kind === "reserve" || f.kind === "refund" || f.kind === "failed") {
      attempts.push({
        captureId: capture.id,
        requestId: f.kind === "reserve" ? f.id : f.reference!,
        minor: f.minor,
        state:
          f.kind === "reserve"
            ? "pending"
            : f.kind === "refund"
              ? "succeeded"
              : "failed",
      });
    }
    if (f.kind === "snapshot") {
      requireFact(
        f.minor <= capture.minor && f.minor >= (snapshot?.minor ?? 0),
      );
      snapshot = f;
      continue;
    }
    if (
      f.kind === "reserve" ||
      f.kind === "failed" ||
      f.kind === "duty" ||
      f.kind === "delivery"
    )
      continue;
    movements.push({
      id: f.id,
      kind: f.kind,
      actor,
      minor: f.minor,
      currency: f.currency,
      orderId: f.orderId,
      approval: review && { id: review.id, reviewer: review.actor },
      reason: f.reason,
      corrects: f.kind === "adjustment" ? f.reference : undefined,
      settlementId: f.kind === "payout" ? f.reference : undefined,
      payoutId: f.kind === "bank" ? f.reference : undefined,
    });
  }
  if (!capture)
    return {
      orderId: first.orderId,
      currency: first.currency,
      basis: first.basis,
      issues: ["No locally validated capture"],
      totals: null,
    };
  const balance = reviewRefunds(capture.id, capture.minor, attempts);
  // The lab capture is the original order snapshot. No customer identity is projected.
  const report = reconcileAmounts(
    {
      orderId: first.orderId,
      currency: first.currency,
      priceMinor: capture.minor,
    },
    movements,
    snapshot && {
      orderId: first.orderId,
      currency: first.currency,
      captureId: capture.id,
      captured: capture.minor,
      refunded: snapshot.minor,
    },
  );
  requireFact(report.refunded === balance.refunded);
  const issues = [...report.issues];
  if (quarantined) issues.push("Unverified evidence held");
  if (balance.reserved) issues.push("Refund pending");
  return {
    orderId: first.orderId,
    currency: first.currency,
    basis: first.basis,
    issues,
    totals: {
      captured: report.captured,
      refunded: report.refunded,
      remaining: report.remaining,
      reserved: balance.reserved,
      status: balance.status,
      fees: report.fees,
      adjustments: report.adjustments,
      net: report.net,
      settlement: report.settlement,
      payout: report.providerPayout,
      bank: report.bankMatched,
      discrepancy: report.discrepancy,
    },
  };
}
