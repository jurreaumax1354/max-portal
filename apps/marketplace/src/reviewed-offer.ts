export type Review = {
  reviewRef: string;
  expiresAt: number;
  offer: { offerId: string; releaseId: string; creatorId: string; revision: number; releaseTitle: string;
    creatorDisplayName: string; currency: string; priceMinor: number };
};
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const label = (value: unknown): value is string => typeof value === "string" && !!value.trim();
const integer = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value);

export function parseReview(value: unknown, release: string): Review {
  if (!record(value) || typeof value.reviewRef !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value.reviewRef)
      || !integer(value.expiresAt) || !record(value.offer)) throw new Error("Invalid offer review.");
  const o = value.offer;
  if (o.releaseId !== release || !label(o.offerId) || !label(o.creatorId) || !integer(o.revision) || o.revision < 1
    || !label(o.releaseTitle) || !label(o.creatorDisplayName) || o.currency !== "USD"
    || !integer(o.priceMinor) || o.priceMinor < 0 || o.priceMinor > 99_999_999
    || o.publication !== "published" || o.qualification !== "eligible" || o.fulfillmentKind !== "virtual")
    throw new Error("Invalid offer review.");
  return {reviewRef:value.reviewRef,expiresAt:value.expiresAt,offer:{offerId:o.offerId,releaseId:release,creatorId:o.creatorId,
    revision:o.revision,releaseTitle:o.releaseTitle,creatorDisplayName:o.creatorDisplayName,currency:o.currency,priceMinor:o.priceMinor}};
}

export function orderId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9-]{36}$/.test(value);
}

export function parseOrder(value: unknown) {
  if (!record(value) || !orderId(value.id) || typeof value.replayed !== "boolean" ||
      !["paid","pending","refunded","failed"].some(status => status === value.status))
    throw new Error("Order unconfirmed. Check your orders before trying again.");
  return {id:value.id,status:value.status,replayed:value.replayed};
}

export function parseCheckout(value: unknown, id: string) {
  if (record(value) && value.id === id) {
    if (value.status === "paid" && value.url === undefined) return null;
    if (value.status === "pending" && typeof value.url === "string") {
      try {
        const url = new URL(value.url);
        if ((url.origin === "https://checkout.stripe.com" || (url.origin==="https://www.sandbox.paypal.com" && url.pathname==="/checkoutnow" && url.searchParams.has("token"))) && !url.username && !url.password) return url.href;
      } catch { /* Show a recovery message below. */ }
    }
  }
  throw new Error("Payment unconfirmed. Check your orders before trying again.");
}
