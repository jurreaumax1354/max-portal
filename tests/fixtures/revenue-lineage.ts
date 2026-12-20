import type { EvidenceCase } from "../../icvs/mmos/revenue-lineage";

export const scenarios = {
  incomplete: "Missing settlement records",
  matched: "Matching records",
  mismatch: "Different reported price",
  duplicate: "Repeated receipt",
  conflict: "Conflicting receipts",
  stale: "Old report version",
  unknown: "Unknown capture source",
  pending: "Pending order",
};
export function lineageFixture(scenario: keyof typeof scenarios): EvidenceCase {
  const at = 1800000000000;
  const review = {
    source: "Marketplace review",
    id: "review-7",
    ownerScope: "scope-A",
    at,
    expiresAt: at + 600000,
    releaseId: "release-3",
    productId: "product-1",
    creatorId: "creator-2",
    offerId: "offer-4",
    revision: 2,
    priceMinor: 1200,
    currency: "USD",
  };
  const order: EvidenceCase["order"] = {
    source: "Marketplace order",
    id: "order-17",
    orderId: "order-17",
    reviewId: "review-7",
    ownerScope: "scope-A",
    at: at + 2000,
    acceptedAt: at + 1000,
    version: 2,
    releaseId: "release-3",
    productId: "product-1",
    creatorId: "creator-2",
    offerId: "offer-4",
    revision: 2,
    priceMinor: 1200,
    currency: "USD",
    status: scenario === "pending" ? "pending" : "paid",
  };
  const projection: EvidenceCase["reports"][number] = {
    source: "Revenue projection",
    id: "line-21",
    orderId: "order-17",
    at: at + 7000,
    version: scenario === "stale" ? 1 : 2,
    status: scenario === "pending" ? "pending" : "paid",
    releaseId: "release-3",
    productId: "product-1",
    creatorId: "creator-2",
    offerId: "offer-4",
    revision: 2,
    priceMinor: scenario === "mismatch" ? 1300 : 1200,
    currency: "USD",
  };
  const common = { orderId: "order-17", minor: 1200, currency: "USD" };
  const capture = {
    ...common,
    kind: "capture" as const,
    id: "capture-9",
    parentId: "order-17",
    at: at + 2000,
    source: scenario === "unknown" ? "Unknown" : "Processor",
  };
  const receipts: EvidenceCase["receipts"] = [
    capture,
    {
      ...common,
      kind: "settlement",
      id: "line-8",
      parentId: "capture-9",
      at: at + 3000,
      source: "Settlement line",
    },
    {
      ...common,
      kind: "payout",
      id: "batch-5",
      parentId: "line-8",
      at: at + 4000,
      source: "Payout",
    },
    {
      ...common,
      kind: "bank",
      id: "receipt-6",
      parentId: "batch-5",
      at: at + 5000,
      source: "Bank receipt",
    },
  ];
  return {
    review,
    order,
    asOf: at + 8000,
    reports: [projection],
    receipts:
      scenario === "pending"
        ? []
        : scenario === "incomplete"
          ? [capture]
          : scenario === "duplicate"
            ? [...receipts, capture]
            : scenario === "conflict"
              ? [...receipts, { ...capture, minor: 1100 }]
              : receipts,
  };
}
