import { verifiedCapture } from "../../apps/customer-payments/src/index";
import { expect, it } from "vitest";
import {
  financeScenario,
  reconcileExercise,
  type Movement,
} from "../../icvs/mmos/finance";

const order = {
  orderId: "sample",
  owner: "a",
  priceMinor: 1200,
  currency: "USD",
  assetDigest: "a".repeat(64),
};
const capture: Movement = {
  orderId: order.orderId,
  id: "c",
  actor: "provider",
  kind: "capture",
  minor: 1200,
  currency: "USD",
};
const refund: Movement = {
  ...capture,
  id: "r",
  kind: "refund",
  minor: 300,
  approval: { id: "approve", reviewer: "reviewer" },
};
const payout: Movement = { ...capture, id: "p", kind: "payout", minor: 860 };
const receipts: Movement[] = [
  capture,
  refund,
  { ...capture, id: "fee", minor: 40, kind: "fee" },
  payout,
];
const bank: Movement = {
  ...payout,
  id: "bank",
  actor: "bank",
  kind: "bank",
  payoutId: "p",
};

it("reconciles partial refund on replay without treating a payout as bank evidence", () => {
  const report = reconcileExercise(order, [...receipts, refund]);
  expect(report).toMatchObject({
    captured: 1200,
    refunded: 300,
    fees: 40,
    net: 860,
    providerPayout: 860,
    bankMatched: null,
  });
  expect(report.journal).toHaveLength(4);
  expect(reconcileExercise(order, [bank, ...receipts]).bankMatched).toBe(860);
  expect(
    reconcileExercise(order, [...receipts, { ...bank, minor: 861 }]).exceptions,
  ).toContain("Finance discrepancy");
  expect(financeScenario().exceptions).toEqual([
    "Partial refund exception",
    "Missing settlement evidence",
    "Failed delivery",
  ]);
});

it("checks ownership and exact bytes after recovery, revokes on a verified full refund", () => {
  expect(reconcileExercise(order, []).delivery("a")).toBe("denied");
  const report = reconcileExercise(order, receipts);
  expect(report.delivery("b", order.assetDigest)).toBe("denied");
  expect(report.delivery("a", "b".repeat(64))).toBe("failed");
  expect(report.delivery("a", order.assetDigest)).toBe("verified");
  const final = reconcileExercise(order, [
    ...receipts,
    {
      ...refund,
      id: "r2",
      minor: 900,
      approval: { id: "approve2", reviewer: "reviewer" },
    },
  ]);
  expect(final.refunded).toBe(1200);
  expect(final.delivery("a")).toBe("denied");
});

it("rejects contradictory, excess, repeated and self-approved movements", () => {
  for (const invalid of [
    { ...refund, id: "another" },
    { ...refund, minor: 301 },
    {
      ...refund,
      id: "r2",
      minor: 901,
      approval: { id: "approve2", reviewer: "reviewer" },
    },
    {
      ...refund,
      actor: "reviewer",
      id: "bad",
      approval: { id: "new", reviewer: "reviewer" },
    },
    { ...capture, id: "other" },
    { ...payout, currency: "EUR" },
    { ...bank, orderId: "other" },
  ]) {
    expect(() => reconcileExercise(order, [...receipts, invalid])).toThrow();
  }
});

it("holds the verified recipient and movement evidence stable after caller edits", () => {
  const input = structuredClone(order);
  const movements = structuredClone(receipts);
  const report = reconcileExercise(input, movements);
  input.owner = "b";
  movements[1].approval!.id = "changed";
  expect(report.delivery("b")).toBe("denied");
  expect(report.journal[1].approval?.id).toBe("approve");
});

const settlement: Movement = { ...payout, kind: "settlement", id: "s" };
const transfer = { ...payout, settlementId: "s" };
const provider = verifiedCapture(
  {
    session_id: "cs_test_a",
    order_id: order.orderId,
    amount: 1200,
    currency: "USD",
  },
  {
    id: "cs_test_a",
    metadata: { orderId: order.orderId },
    amount_total: 1200,
    currency: "usd",
    payment_status: "paid",
    status: "complete",
    livemode: false,
    client_reference_id: order.orderId,
    payment_intent: {
      livemode: false,
      status: "succeeded",
      latest_charge: {
        id: "c",
        livemode: false,
        captured: true,
        amount_captured: 1200,
        status: "succeeded",
        paid: true,
        amount: 1200,
        currency: "usd",
        amount_refunded: 300,
        refunded: false,
      },
    },
  },
);
const partial = [...receipts.slice(0, 3), settlement, transfer, bank];

it("matches a dedicated settlement, payout and bank receipt with provider-confirmed refunds", () => {
  const report = reconcileExercise(order, [...partial, settlement], provider);
  expect(report).toMatchObject({
    orderValue: 1200,
    captured: 1200,
    refunded: 300,
    remaining: 900,
    fees: 40,
    adjustments: 0,
    settlement: 860,
    providerPayout: 860,
    bankAmount: 860,
    discrepancy: 0,
    matched: true,
    issues: [],
    replayed: ["s"],
  });
  expect(
    reconcileExercise(order, partial, { ...provider, refunded: 299 }).issues,
  ).toContain("Provider refund discrepancy");
  expect(
    reconcileExercise(order, partial, { ...provider, captureId: "another" })
      .matched,
  ).toBe(false);
  for (const mismatch of [
    { currency: "EUR" },
    { orderId: "other" },
    { captured: 1300 },
  ])
    expect(
      reconcileExercise(order, partial, { ...provider, ...mismatch }).matched,
    ).toBe(false);
  expect(reconcileExercise(order, partial).matched).toBe(false);
  expect(() =>
    reconcileExercise(
      order,
      [...partial, { ...settlement, id: "s2" }],
      provider,
    ),
  ).toThrow("Duplicate settlement");
});

it("reconciles two partial refunds and keeps approved fee corrections as immutable evidence", () => {
  const second = {
    ...refund,
    id: "r2",
    minor: 10,
    approval: { id: "second", reviewer: "reviewer" },
  };
  const correction: Movement = {
    ...capture,
    kind: "adjustment",
    id: "adjustment",
    minor: 10,
    corrects: "fee",
    reason: "Synthetic fee credit",
    approval: { id: "credit", reviewer: "reviewer" },
  };
  const report = reconcileExercise(order, [...partial, second, correction], {
    ...provider,
    refunded: 310,
  });
  expect(report).toMatchObject({
    remaining: 890,
    fees: 40,
    adjustments: 10,
    net: 860,
    matched: true,
  });
  expect(report.journal[2].minor).toBe(40);
  expect(Object.isFrozen(report.journal)).toBe(true);
  expect(Object.isFrozen(report.journal.at(-1))).toBe(true);
  expect(Object.isFrozen(report.journal.at(-1)?.approval)).toBe(true);
  for (const invalid of [
    { reason: "" },
    { corrects: "unknown" },
    { minor: 41 },
  ])
    expect(() =>
      reconcileExercise(
        order,
        [...partial, { ...correction, ...invalid }],
        provider,
      ),
    ).toThrow();
});

it("holds unmatched settlement, payout, timing and bank exceptions independently", () => {
  const base = partial.slice(0, 3);
  const cases: [Movement[], string][] = [
    [[], "Missing provider settlement"],
    [[settlement], "Missing payout"],
    [[settlement, transfer], "Payout in transit"],
    [[{ ...settlement, minor: 840 }, transfer, bank], "Settlement mismatch"],
    [[settlement, { ...transfer, minor: 845 }, bank], "Unmatched payout"],
    [
      [settlement, { ...transfer, settlementId: "wrong" }, bank],
      "Unmatched payout",
    ],
    [[settlement, transfer, { ...bank, minor: 800 }], "Bank mismatch"],
  ];
  for (const [entries, issue] of cases) {
    const result = reconcileExercise(order, [...base, ...entries], provider);
    expect(result.issues).toContain(issue);
    expect(result.matched).toBe(false);
  }
  expect(
    reconcileExercise(
      order,
      [...base, settlement, transfer, { ...bank, minor: 800 }],
      provider,
    ).discrepancy,
  ).toBe(60);
  expect(reconcileExercise(order, [], provider).issues).toContain(
    "Missing capture",
  );
});
