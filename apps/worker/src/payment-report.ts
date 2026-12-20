import {
  paymentReport,
  type PaymentEvidence,
} from "../../../icvs/mmos/payment-evidence";
import type { EvidenceCase } from "../../../icvs/mmos/revenue-lineage";

// Internal only: no browser-to-database contract. The caller supplies an
// independently authorized, scoped report snapshot, never arbitrary user data.
export async function pilotPaymentReport(db: D1Database, input: EvidenceCase) {
  const order = input.order;
  const row = await db
    .prepare(
      `SELECT o.provider_ref FROM marketplace_orders o JOIN marketplace_attempts a ON a.order_id=o.id
 WHERE o.id=? AND o.status=? AND o.price_minor=? AND o.currency=? AND o.release_id=? AND o.accepted_at=?
 AND o.review_ref_hash IS NOT NULL AND a.state='linked' AND a.observed_ref=o.provider_ref
 AND json_extract(o.accepted_terms,'$.offerId')=? AND json_extract(o.accepted_terms,'$.revision')=?
 AND json_extract(o.accepted_terms,'$.productId')=? AND json_extract(o.accepted_terms,'$.creatorId')=?`,
    )
    .bind(
      order.orderId,
      order.status,
      order.priceMinor,
      order.currency,
      order.releaseId,
      order.acceptedAt,
      order.offerId,
      order.revision,
      order.productId,
      order.creatorId,
    )
    .first<{ provider_ref: string }>();
  if (!row) throw Error("Unverified order snapshot");
  const { results } = await db
    .prepare(
      `SELECT outcome,evidence FROM marketplace_attempt_events WHERE order_id=? AND outcome GLOB 'stripe-test:*' ORDER BY rowid LIMIT 101`,
    )
    .bind(order.orderId)
    .all<{ outcome: string; evidence: string }>();
  if (results.length > 100) throw Error("Evidence window incomplete");
  const events = results.map(({ outcome, evidence }) => {
    const event = JSON.parse(evidence) as PaymentEvidence;
    if (outcome !== "stripe-test:" + event.eventId)
      throw Error("Event reference mismatch");
    return event;
  });
  return paymentReport(input, row.provider_ref, events);
}
