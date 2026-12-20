import { describe, expect, it, vi } from "vitest";
import { revenueExceptions } from "../../icvs/mmos/revenue-exceptions";
import { revenueRehearsal } from "../../icvs/mmos/revenue-rehearsal";
import type { Movement } from "../../icvs/mmos/finance";
import fixture from "../fixtures/revenue-matrix.json";

const selection = {
  demandId: "learning-demand",
  capabilityId: "workshop",
  channelId: "storefront",
  consent: true,
};
const order = { orderId: "fixture-order", currency: "CAD", priceMinor: 1200 };
const capture: Movement = {
  ...order,
  id: "capture",
  kind: "capture",
  minor: 1200,
  actor: "fixture-maker",
};

describe("read-only revenue exceptions", () => {
  it("preserves default output and returns an empty report for matched evidence", () => {
    const matched = { ...selection, settlement: "matched" } as const;
    const standard = revenueRehearsal(fixture, 1800000000000, matched);
    const { exceptionSummary, ...remaining } = revenueRehearsal(
      fixture,
      1800000000000,
      matched,
      true,
    );
    expect(remaining).toEqual(standard);
    expect(exceptionSummary).toEqual({ count: 0, breakdown: {}, entries: [] });
  });
  it.each([
    ["missing", "settlement-evidence", "Missing provider settlement"],
    ["in-transit", "bank-evidence", "Payout in transit"],
    ["mismatch", "reconciliation-difference", "Bank mismatch"],
  ] as const)(
    "reports %s evidence without approving financial close",
    (settlement, category, observed) => {
      const report = revenueRehearsal(
        fixture,
        1800000000000,
        { ...selection, settlement },
        true,
      );
      expect(report.brief.actualRevenue).toBeNull();
      expect(report.exceptionSummary?.entries).toContainEqual(
        expect.objectContaining({ category, observed, status: "OPEN" }),
      );
      if (settlement === "mismatch")
        expect(
          report.exceptionSummary?.entries.find((e) => e.observed === observed)
            ?.explanation,
        ).toContain("1 CAD minor units");
    },
  );
  it("identifies missing, conflicting and orphan references without counting replay twice", () => {
    const wrong = { ...capture, orderId: "another-order" };
    const settlement = {
      ...capture,
      id: "settlement",
      kind: "settlement",
    } as const;
    expect(
      revenueExceptions("fixture", order, [settlement]).breakdown,
    ).toMatchObject({
      "payment-reference": 1,
      "settlement-correlation": 1,
      "provider-evidence": 1,
    });
    expect(
      revenueExceptions("fixture", undefined, [capture]).breakdown,
    ).toEqual({ "order-correlation": 1 });
    const result = revenueExceptions("fixture", order, [
      capture,
      { ...capture },
      wrong,
    ]);
    expect(
      result.entries
        .filter((e) => e.category === "event-reference")
        .map((e) => e.status),
    ).toEqual(["RESOLVED_IN_FIXTURE", "OPEN"]);
    expect(result.breakdown["order-correlation"]).toBe(1);
    expect(
      revenueExceptions("fixture", order, [capture], {
        captureId: "wrong-ref",
        orderId: order.orderId,
        currency: order.currency,
        captured: 1200,
        refunded: 0,
      }).breakdown["payment-reference"],
    ).toBe(1);
  });
  it("reports unsupported refunds and corrections without performing a write or request", () => {
    const adjustment: Movement = Object.freeze({
      ...capture,
      id: "adjustment",
      kind: "adjustment",
      minor: 1,
    });
    const refund: Movement = Object.freeze({
      ...capture,
      id: "refund",
      kind: "refund",
      minor: 1,
    });
    const movements = Object.freeze([
      Object.freeze(capture),
      adjustment,
      refund,
    ]);
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("No network permitted"));
    try {
      const result = revenueExceptions(
        "fixture",
        Object.freeze(order),
        movements,
      );
      expect(result.breakdown).toMatchObject({
        "approval-evidence": 2,
        "adjustment-evidence": 1,
      });
      expect(revenueExceptions("fixture", order, movements)).toEqual(result);
      expect(revenueExceptions("fixture").entries[0]?.status).toBe(
        "NOT_ASSESSABLE",
      );
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
