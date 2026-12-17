import { expect, it } from "vitest";
import { reviewRefunds } from "../../icvs/mmos/refunds";
import { reconcileExercise } from "../../icvs/mmos/finance";

const captureId = "synthetic-capture";
const pending = {
  captureId,
  requestId: "r1",
  minor: 300,
  state: "pending",
} as const;
const success = { ...pending, state: "succeeded" } as const;
const second = { ...pending, requestId: "r2", minor: 900 };

it("reserves uncertain refunds, releases failures and requires a distinct retry", () => {
  const failed = { ...pending, state: "failed" } as const;
  expect(reviewRefunds(captureId, 1200, [pending, pending])).toMatchObject({
    reserved: 300,
    available: 900,
    refunded: 0,
  });
  expect(reviewRefunds(captureId, 1200, [pending, failed])).toMatchObject({
    reserved: 0,
    available: 1200,
  });
  expect(() =>
    reviewRefunds(captureId, 1200, [pending, failed, success]),
  ).toThrow();
  const retry = { ...pending, requestId: "retry" };
  const result = reviewRefunds(captureId, 1200, [
    pending,
    failed,
    retry,
    { ...retry, state: "succeeded" },
  ]);
  expect(result).toMatchObject({
    refunded: 300,
    remaining: 900,
    available: 900,
    status: "paid",
  });
});

it("rejects excess, changed, orphan or unrelated movements, including competing reservations", () => {
  for (const events of [
    [success],
    [pending, { ...second, minor: 901 }],
    [pending, success, { ...second, minor: 901 }],
    [pending, { ...success, minor: 1 }],
    [{ ...pending, captureId: "other" }],
  ]) {
    expect(() => reviewRefunds(captureId, 1200, events)).toThrow();
  }
});

it("feeds only confirmed, deduplicated receipts into reconciliation and entitlement policy", () => {
  const completed = { ...second, state: "succeeded" } as const;
  const position = reviewRefunds(captureId, 1200, [
    pending,
    success,
    success,
    second,
    completed,
    completed,
  ]);
  const source = {
    orderId: "synthetic-order",
    currency: "USD",
    actor: "finance",
  };
  const report = reconcileExercise(
    { ...source, owner: "a", priceMinor: 1200, assetDigest: "a".repeat(64) },
    [
      { ...source, id: captureId, kind: "capture", minor: 1200 },
      ...position.history
        .filter((e) => e.state === "succeeded")
        .map((e) => ({
          ...source,
          id: e.requestId,
          kind: "refund" as const,
          minor: e.minor,
          approval: { id: "approved-" + e.requestId, reviewer: "reviewer" },
        })),
    ],
    {
      ...source,
      captureId,
      captured: position.captured,
      refunded: position.refunded,
    },
  );
  expect(position).toMatchObject({
    status: "refunded",
    remaining: 0,
    reserved: 0,
  });
  expect(report).toMatchObject({ refunded: 1200, remaining: 0, net: 0 });
  expect(report.delivery("a")).toBe("denied");
});
