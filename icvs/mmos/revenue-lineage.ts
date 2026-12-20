// Offline, single-order rehearsal. Never join aggregate currency totals to an individual.
import type { Movement } from "./finance";

type Terms = {
  releaseId: string;
  offerId: string;
  revision: number;
  productId: string;
  creatorId: string;
  currency: string;
  priceMinor: number;
};
type Stamp = { id: string; at: number; source: string };
type State = "paid" | "pending" | "failed" | "refunded";
type Snapshot = Stamp &
  Terms & { orderId: string; status: State; version: number };
export type EvidenceCase = {
  asOf: number;
  review: Stamp & Terms & { ownerScope: string; expiresAt: number };
  order: Snapshot & {
    ownerScope: string;
    reviewId: string;
    acceptedAt: number;
  };
  reports: readonly Snapshot[];
  // Dedicated full-price capture, no deductions or split payouts in this fixture contract.
  receipts: readonly (Stamp &
    Pick<Movement, "orderId" | "currency" | "minor"> & {
      kind: "capture" | "settlement" | "payout" | "bank";
      parentId: string;
    })[];
};
type Status =
  | "MATCHED"
  | "INCOMPLETE"
  | "MISMATCHED"
  | "DUPLICATE"
  | "STALE"
  | "UNVERIFIED"
  | "NOT_APPLICABLE";
type Fields = Record<string, string | number>;
const terms = (r: Terms) => ({
  releaseId: r.releaseId,
  offerId: r.offerId,
  revision: r.revision,
  productId: r.productId,
  creatorId: r.creatorId,
  priceMinor: r.priceMinor,
  currency: r.currency,
});
const snapshot = (r: Snapshot) => ({
  ...terms(r),
  orderId: r.orderId,
  status: r.status,
  version: r.version,
});
const time = (n: number) =>
  Number.isSafeInteger(n) && n > 0 && n <= 8640000000000000;
const valid = (v: unknown) =>
  typeof v === "string" ? !!v.trim() : Number.isSafeInteger(v);
const describe = (fields: Fields) =>
  Object.entries(fields)
    .map(([key, v]) => key + ": " + (valid(v) ? v : "missing"))
    .join(" · ");

export function reconcileLineage({
  review,
  order,
  reports,
  receipts,
  asOf,
}: EvidenceCase) {
  const rows: {
    category: string;
    status: Status;
    observed: string;
    expected: string;
    reason: string;
  }[] = [];
  function compare<T extends Stamp>(
    category: string,
    source: string,
    records: readonly T[],
    expected: Fields,
    fields: (r: T) => Fields,
    earliest: number,
    required = true,
    version?: (r: T) => number,
    hold?: [Status, string],
  ) {
    const observed = records.map((r) =>
      describe({ source: r.source, id: r.id, at: r.at, ...fields(r) }),
    );
    const finish = (status: Status, reason: string) => {
      rows.push({
        category,
        status,
        observed: observed.join(" / ") || "No record",
        expected: required
          ? source + " · " + describe(expected)
          : "No movement expected",
        reason,
      });
      return status === "MATCHED";
    };
    if (hold) return finish(...hold);
    if (!records.length)
      return required
        ? finish("INCOMPLETE", "Required record absent.")
        : finish("NOT_APPLICABLE", "No paid movement required for this order.");
    if (records.length > 1)
      return new Set(
        records.map((r) => JSON.stringify([r.source, r.id, r.at, fields(r)])),
      ).size === 1
        ? finish("DUPLICATE", "Repeated evidence; never counted twice.")
        : finish("MISMATCHED", "Conflicting candidates; none selected.");
    const r = records[0];
    if (r.source !== source)
      return finish(
        "UNVERIFIED",
        "Source is outside the designated fixture contract.",
      );
    if (!required)
      return finish("MISMATCHED", "Unexpected movement for this order state.");
    const actual = fields(r);

    if (
      !valid(r.id) ||
      !time(r.at) ||
      !time(asOf) ||
      !time(earliest) ||
      [...Object.values(actual), ...Object.values(expected)].some(
        (v) => !valid(v),
      )
    )
      return finish(
        "INCOMPLETE",
        "Required identifier, time or value missing.",
      );
    if (r.at > asOf)
      return finish("MISMATCHED", "Record is after the reporting cutoff.");
    const differences = Object.keys(expected).filter(
      (k) => expected[k] !== actual[k],
    );
    if (differences.includes("orderId"))
      return finish("MISMATCHED", "Wrong order reference.");
    if (r.at < earliest || (version && version(r) < order.version))
      return finish("STALE", "Record predates the required snapshot or event.");
    if (differences.length)
      return finish("MISMATCHED", "Different " + differences.join(", ") + ".");
    return finish("MATCHED", "Required fixture fields agree.");
  }
  function reviewHold(): [Status, string] | undefined {
    if (review.source !== "Marketplace review")
      return ["UNVERIFIED", "Review source unknown."];
    if (
      !time(review.at) ||
      !time(review.expiresAt) ||
      !time(order.acceptedAt) ||
      !Number.isSafeInteger(order.version)
    )
      return [
        "INCOMPLETE",
        "Missing review time, expiry, acceptance or order version.",
      ];
    if (
      order.acceptedAt < review.at ||
      order.acceptedAt >= review.expiresAt ||
      !Number.isSafeInteger(order.revision) ||
      order.revision < 1 ||
      order.version < 1 ||
      order.currency !== "USD" ||
      !Number.isSafeInteger(order.priceMinor) ||
      order.priceMinor < 0 ||
      order.priceMinor > 99999999
    )
      return ["MISMATCHED", "Outside review window or pilot terms."];
  }
  const accepted = compare(
    "Acceptance",
    "Marketplace order",
    [order],
    {
      ...terms(review),
      reviewId: review.id,
      ownerScope: review.ownerScope,
      id: order.orderId,
      reviewSource: "Marketplace review",
    },
    (o) => ({
      ...terms(o),
      reviewId: o.reviewId,
      ownerScope: o.ownerScope,
      id: o.id,
      reviewSource: review.source,
    }),
    order.acceptedAt,
    true,
    undefined,
    reviewHold(),
  );
  const upstream: [Status, string] | undefined = accepted
    ? undefined
    : ["UNVERIFIED", "Cannot establish the accepted order."];
  compare(
    "Order reporting",
    "Revenue projection",
    reports,
    snapshot(order),
    snapshot,
    order.at,
    true,
    (r) => r.version,
    upstream,
  );
  const required =
    order.priceMinor !== 0 &&
    order.status !== "pending" &&
    order.status !== "failed";
  let parent: Stamp | undefined = order;
  for (const [kind, source] of [
    ["capture", "Processor"],
    ["settlement", "Settlement line"],
    ["payout", "Payout"],
    ["bank", "Bank receipt"],
  ] as const) {
    const selected = receipts.filter((r) => r.kind === kind);
    const matched: boolean = compare(
      kind,
      source,
      selected,
      {
        orderId: order.orderId,
        parentId: parent?.id ?? "",
        currency: order.currency,
        minor: order.priceMinor,
      },
      (r) => ({
        orderId: r.orderId,
        parentId: r.parentId,
        currency: r.currency,
        minor: r.minor,
      }),
      parent === order ? order.acceptedAt : (parent?.at ?? NaN),
      required,
      undefined,
      upstream ??
        (order.status === "refunded"
          ? [
              "UNVERIFIED",
              "Refund evidence requires separate net reconciliation.",
            ]
          : undefined),
    );
    parent = matched ? selected[0] : undefined;
  }
  const exceptions = rows.filter(
    (r) => r.status !== "MATCHED" && r.status !== "NOT_APPLICABLE",
  );
  const counts: Partial<Record<Status, number>> = {};
  for (const row of exceptions)
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  return { rows, counts, exceptionCount: exceptions.length };
}
