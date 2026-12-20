import { paymentReport, type PaymentEvidence } from "./payment-evidence";
import type { EvidenceCase } from "./revenue-lineage";

export type State =
  "PENDING" | "ACTIVE" | "SUSPENDED" | "CANCELLED" | "REVOKED" | "EXPIRED";
export type Offer = {
  mode: "synthetic";
  extension: string;
  productId: string;
  releaseId: string;
  offerId: string;
  revision: number;
  capabilities: readonly string[];
  opensAt: number;
  expiresAt: number;
  durationMs: number;
  priceMinor: number;
  currency: string;
};
type Event = PaymentEvidence & {
  mode: "synthetic";
  customer: string;
  offerId: string;
  revision: number;
  attemptId: string;
};
type Action = "SUSPENDED" | "ACTIVE" | "CANCELLED" | "REVOKED";
const transitions: Record<State, readonly Action[]> = {
  PENDING: ["CANCELLED", "REVOKED"],
  ACTIVE: ["SUSPENDED", "CANCELLED", "REVOKED"],
  SUSPENDED: ["ACTIVE", "CANCELLED", "REVOKED"],
  EXPIRED: ["REVOKED"],
  CANCELLED: ["REVOKED"],
  REVOKED: [],
};

// Isolated exercise only. Never register this class as an identity, grant or provider service.
export function entitlementRehearsal(
  offer: Offer,
  source: EvidenceCase,
  attemptId: string,
  sessionId: string,
) {
  const snapshot = structuredClone(source);
  const terms = structuredClone(offer);
  const { order, review } = snapshot;
  const keys = [
    "offerId",
    "revision",
    "priceMinor",
    "currency",
    "productId",
    "releaseId",
  ] as const;
  if (
    terms.mode !== "synthetic" ||
    !order.ownerScope ||
    !attemptId ||
    !sessionId ||
    !terms.capabilities.length ||
    terms.durationMs <= 0 ||
    !Number.isSafeInteger(order.acceptedAt + terms.durationMs) ||
    order.acceptedAt < terms.opensAt ||
    order.acceptedAt >= terms.expiresAt ||
    order.acceptedAt < review.at ||
    order.acceptedAt >= review.expiresAt ||
    review.ownerScope !== order.ownerScope ||
    review.id !== order.reviewId ||
    keys.some((key) => terms[key] !== order[key] || terms[key] !== review[key])
  )
    throw Error("Offer or review does not match the exercise order");
  let status: State = "PENDING",
    end = 0,
    lastAt = order.acceptedAt;
  let accepted: Event | undefined;
  const history: {
    at: number;
    from: State;
    to: State;
    ref: string;
    actor: string;
  }[] = [];
  const current = (now: number): State =>
    (status === "ACTIVE" || status === "SUSPENDED") && now >= end
      ? "EXPIRED"
      : status;
  const set = (to: State, now: number, ref: string, actor: string) => {
    history.push({ at: now, from: current(now), to, ref, actor });
    status = to;
    lastAt = now;
  };
  return {
    provision(input: Event, now: number) {
      if (
        accepted &&
        input.eventId === accepted.eventId &&
        Object.keys({ ...accepted, ...input }).every(
          (k) => input[k as keyof Event] === accepted![k as keyof Event],
        )
      )
        return "REPLAY";
      if (
        status !== "PENDING" ||
        input.mode !== "synthetic" ||
        input.state !== "captured" ||
        !input.eventId ||
        !input.captureId ||
        input.refunded !== undefined ||
        input.customer !== order.ownerScope ||
        input.orderId !== order.orderId ||
        input.sessionId !== sessionId ||
        input.attemptId !== attemptId ||
        input.offerId !== terms.offerId ||
        input.revision !== terms.revision ||
        input.amount !== terms.priceMinor ||
        input.currency !== terms.currency ||
        !Number.isSafeInteger(input.at) ||
        !Number.isSafeInteger(now) ||
        input.at < lastAt ||
        input.at > now ||
        now >= input.at + terms.durationMs ||
        !Number.isSafeInteger(input.at + terms.durationMs)
      )
        return "REJECTED";
      accepted = structuredClone(input);
      end = input.at + terms.durationMs;
      set("ACTIVE", now, input.eventId, "fixture-payment");
      return "PROVISIONED";
    },
    decide(actor: string, next: Action, now: number) {
      if (
        actor !== "fixture-reviewer" ||
        !Number.isSafeInteger(now) ||
        now < lastAt ||
        !transitions[current(now)].includes(next)
      )
        return false;
      set(next, now, order.orderId, actor);
      return true;
    },
    permits(
      customer: string,
      orderRef: string,
      capability: string,
      now: number,
    ) {
      return (
        Number.isSafeInteger(now) &&
        now >= lastAt &&
        customer === order.ownerScope &&
        orderRef === order.orderId &&
        current(now) === "ACTIVE" &&
        terms.capabilities.includes(capability)
      );
    },
    inspect(now: number) {
      // WP003 shared reconciliation; discard any supplied financial receipts.
      // The derived paid status below applies only inside this synthetic report.
      const synthetic = structuredClone(snapshot);
      synthetic.receipts = [];
      synthetic.asOf = now;
      synthetic.order.status = accepted ? "paid" : "pending";
      const reports = synthetic.reports.map((r) => ({
        ...r,
        status: synthetic.order.status,
      }));
      return {
        mode: "synthetic" as const,
        status: current(now),
        history: structuredClone(history),
        settlement: "UNVERIFIED" as const,
        recognizedRevenue: null,
        reconciliation: paymentReport(
          { ...synthetic, reports },
          sessionId,
          accepted ? [accepted] : [],
        ),
      };
    },
  };
}
