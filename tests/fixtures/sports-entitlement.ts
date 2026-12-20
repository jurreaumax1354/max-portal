import {
  entitlementRehearsal,
  type Offer,
} from "../../icvs/mmos/entitlement-rehearsal";
import { lineageFixture } from "./revenue-lineage";
export function sportsRehearsal() {
  const source = lineageFixture("matched");
  Object.assign(source.order, {
    offerId: "fixture-sports-offer",
    productId: "fixture-intelligence-desk",
    releaseId: "fixture-sports-release",
  });
  for (const row of [source.review, ...source.reports])
    Object.assign(row, {
      offerId: source.order.offerId,
      productId: source.order.productId,
      releaseId: source.order.releaseId,
    });
  const offer: Offer = {
    ...source.order,
    mode: "synthetic",
    extension: "MAX-SPORTS",
    opensAt: source.review.at,
    expiresAt: source.review.expiresAt,
    durationMs: 60_000,
    capabilities: ["desk-analysis"],
  };
  const at = source.asOf;
  const event = {
    mode: "synthetic",
    state: "captured",
    eventId: "fixture-payment",
    captureId: "fixture-charge",
    at,
    customer: source.order.ownerScope,
    orderId: source.order.orderId,
    sessionId: "fixture-session",
    attemptId: "fixture-attempt",
    offerId: offer.offerId,
    revision: offer.revision,
    amount: offer.priceMinor,
    currency: offer.currency,
  } as const;
  const model = entitlementRehearsal(
    offer,
    source,
    event.attemptId,
    event.sessionId,
  );
  return { model, offer, source, event, at };
}
