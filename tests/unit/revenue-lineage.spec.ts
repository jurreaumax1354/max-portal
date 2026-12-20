import { it, expect } from "vitest";
import { lineageFixture, scenarios } from "../fixtures/revenue-lineage";
import { reconcileLineage } from "../../icvs/mmos/revenue-lineage";
import {
  parseReview,
  parseOrder,
} from "../../apps/marketplace/src/reviewed-offer";
import { protectPortal, sha256 } from "../../apps/worker/src/access";
import { marketplaceApi } from "../../apps/worker/src/marketplace";
import type { Env } from "../../apps/worker/src/types";

for (const [key, index, status] of [
  ["matched", 5, "MATCHED"],
  ["incomplete", 3, "INCOMPLETE"],
  ["duplicate", 2, "DUPLICATE"],
  ["conflict", 2, "MISMATCHED"],
  ["mismatch", 1, "MISMATCHED"],
  ["stale", 1, "STALE"],
  ["unknown", 2, "UNVERIFIED"],
  ["pending", 2, "NOT_APPLICABLE"],
] as const)
  it(scenarios[key], () => {
    const input = lineageFixture(key);
    const before = structuredClone(input);
    const result = reconcileLineage(input);
    expect(result.rows[index].status).toBe(status);
    expect(result).toEqual(reconcileLineage(before));
    expect(input).toEqual(before);
    expect(result.exceptionCount === 0).toBe(
      key === "matched" || key === "pending",
    );
    if (["duplicate", "conflict", "unknown"].includes(key))
      expect(result.rows[5].status).toBe("INCOMPLETE");
  });
it("traces one synthetic order through all dedicated payout links", () => {
  const { rows } = reconcileLineage(lineageFixture("matched"));
  expect(rows.every((r) => r.status === "MATCHED")).toBe(true);
  for (const [index, id] of [
    "review-7",
    "order-17",
    "order-17",
    "capture-9",
    "line-8",
    "batch-5",
  ].entries()) {
    expect(rows[index].observed).toContain(id);
    expect(rows[index].expected).toContain(id);
  }
});
it("holds missing, repeated, wrong-order and late report records", () => {
  const x = lineageFixture("matched"),
    r = x.reports[0];
  const report = (reports: typeof x.reports) =>
    reconcileLineage({ ...x, reports }).rows[1].status;
  expect(report([])).toBe("INCOMPLETE");
  expect(report([r, r])).toBe("DUPLICATE");
  expect(report([{ ...r, orderId: "another" }])).toBe("MISMATCHED");
  expect(report([{ ...r, at: x.asOf + 1 }])).toBe("MISMATCHED");
  expect(report([{ ...r, at: x.order.at - 1 }])).toBe("STALE");
});
it("keeps bank and settlement evidence distinct", () => {
  const x = lineageFixture("matched");
  const rows = reconcileLineage({
    ...x,
    receipts: x.receipts.map((r) =>
      r.kind === "bank" ? { ...r, parentId: "wrong" } : r,
    ),
  }).rows;
  expect(rows[3].status).toBe("MATCHED");
  expect(rows[5].status).toBe("MISMATCHED");
  expect(reconcileLineage(lineageFixture("incomplete")).exceptionCount).toBe(3);
});
it("binds acceptance to scope, terms and review window", () => {
  const x = lineageFixture("matched");
  for (const change of [
    { ownerScope: "other" },
    { priceMinor: 100 },
    { currency: "CAD" },
    { releaseId: "other" },
    { revision: 1 },
    { acceptedAt: x.review.expiresAt },
  ])
    expect(
      reconcileLineage({ ...x, order: { ...x.order, ...change } }).rows[0]
        .status,
    ).not.toBe("MATCHED");
});
it("WP018 review parser rejects a different release, preview or unsupported currency", () => {
  const { review } = lineageFixture("matched");
  const offer = {
    ...review,
    releaseTitle: "Test",
    creatorDisplayName: "Fixture",
    publication: "published",
    qualification: "eligible",
    fulfillmentKind: "virtual",
  };
  const read = (changes: object) =>
    parseReview(
      {
        reviewRef: "x".repeat(43),
        offer: { ...offer, ...changes },
        expiresAt: review.expiresAt,
      },
      review.releaseId,
    );
  expect(read({}).offer.priceMinor).toBe(1200);
  for (const change of [
    { releaseId: "wrong" },
    { qualification: "preview_only" },
    { currency: "CAD" },
  ])
    expect(() => read(change)).toThrow();
  expect(() =>
    parseOrder({ id: "listing", status: "paid", replayed: false }),
  ).toThrow();
});
it("customer session cannot open Portal revenue; Read Only can read but not write", async () => {
  const token = crypto.randomUUID();
  const env = {
    STAFF_CREDENTIALS: JSON.stringify([
      { id: "staff", role: "Read Only", tokenSha256: await sha256(token) },
    ]),
  } as Env;
  const request = (method: string, staff = false) =>
    new Request("https://portal.test/api/revenue", {
      method,
      headers: staff
        ? { Authorization: "Bearer " + token }
        : { cookie: "max_session=" + "a".repeat(64) },
    });
  expect(await protectPortal(request("GET"), env)).toMatchObject({
    status: 401,
  });
  expect(await protectPortal(request("GET", true), env)).toMatchObject({
    role: "Read Only",
  });
  expect(await protectPortal(request("POST", true), env)).toMatchObject({
    status: 403,
  });
  const market = {
    DB: {
      prepare: (sql: string) => {
        if (!sql.includes("FROM customer_sessions"))
          throw Error("Unexpected read or write");
        return {
          bind: () => ({
            first: async () => ({ id: "customer", name: "Test" }),
          }),
        };
      },
    },
  } as unknown as Env;
  expect((await marketplaceApi(request("GET"), market)).status).toBe(404);
});

it("does not validate receipts against untrusted acceptance or refunded face value", () => {
  const x = lineageFixture("matched");
  for (const order of [
    { ...x.order, source: "unknown" },
    { ...x.order, status: "refunded" as const },
  ])
    expect(reconcileLineage({ ...x, order }).rows[5].status).toBe("UNVERIFIED");
});
