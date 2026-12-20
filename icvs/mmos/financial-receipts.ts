// Local evidence projection. Never substitute an audit receipt for a journal entry.
export const receiptStream = "commerce.test.receipt";
export const issueStream = "commerce.test.issue";
export const receiptActor = "sandbox-receiver";
export type Receipt = {
  eventId: string;
  digest: string;
  type: string;
  at: number;
  order?: string;
  metadataOrder?: string;
  session?: string;
  intent?: string;
  charge?: string;
  dispute?: string;
  amount?: number;
  currency?: string;
  refunded?: number;
};
const ref = (v: unknown, pattern: RegExp) =>
  typeof v === "string" && pattern.test(v) ? v : undefined;
const minor = (v: unknown) =>
  typeof v === "number" && Number.isSafeInteger(v) ? v : undefined;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function projection(
  eventId: string,
  digest: string,
  type: string,
  at: number,
  data: Record<string, unknown>,
): Receipt {
  const checkout = type.startsWith("checkout.");
  const dispute = type.startsWith("charge.dispute.");
  const metadata = data.metadata as { orderId?: unknown } | null;
  return {
    eventId,
    digest,
    type,
    at,
    order: ref(data.client_reference_id, uuid),
    metadataOrder: ref(metadata?.orderId, uuid),
    session: checkout
      ? ref(data.id, /^cs_test_[a-zA-Z0-9_]{1,184}$/)
      : undefined,
    intent: ref(
      type.startsWith("payment_intent.") ? data.id : data.payment_intent,
      /^pi_[a-zA-Z0-9_]{1,189}$/,
    ),
    charge: ref(dispute ? data.charge : data.id, /^ch_[a-zA-Z0-9_]{1,189}$/),
    dispute: dispute ? ref(data.id, /^dp_[a-zA-Z0-9_]{1,189}$/) : undefined,
    amount: minor(checkout ? data.amount_total : data.amount),
    currency: ref(data.currency, /^[a-z]{3}$/),
    refunded: minor(data.amount_refunded),
  };
}
