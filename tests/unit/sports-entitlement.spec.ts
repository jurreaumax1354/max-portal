import { expect, it } from "vitest";
import { sportsRehearsal } from "../fixtures/sports-entitlement";
import { entitlementRehearsal } from "../../icvs/mmos/entitlement-rehearsal";
it("binds the synthetic offer, allows only the single capability and reconciles without settlement", () => {
  const { model, event, source, at } = sportsRehearsal();
  const original = structuredClone(source);
  expect(model.provision(event, at)).toBe("PROVISIONED");
  expect(model.provision({ ...event }, at)).toBe("REPLAY");
  expect(model.inspect(at).history).toHaveLength(1);
  expect(
    model.permits(event.customer, event.orderId, "desk-analysis", at),
  ).toBe(true);
  for (const [owner, ref, cap] of [
    ["foreign", event.orderId, "desk-analysis"],
    [event.customer, "offer-ref", "desk-analysis"],
    [event.customer, event.orderId, "staff-console"],
  ])
    expect(model.permits(owner, ref, cap, at)).toBe(false);
  const report = model.inspect(at);
  expect(report.settlement).toBe("UNVERIFIED");
  expect(report.recognizedRevenue).toBeNull();
  expect(
    report.reconciliation.lineage.rows.find(
      (row) => row.category === "settlement",
    )?.status,
  ).toBe("INCOMPLETE");
  expect(source).toEqual(original);
});
it.each([
  { orderId: "other" },
  { customer: "other" },
  { offerId: "other" },
  { revision: 3 },
  { attemptId: "wrong" },
  { sessionId: "other" },
  { captureId: "" },
  { currency: "CAD" },
  { amount: 7 },
  { state: "pending" as const },
  { at: 1 },
])("rejects mismatched or incomplete input %j", (patch) => {
  const { model, event, at } = sportsRehearsal();
  expect(model.provision({ ...event, ...patch }, at)).toBe("REJECTED");
  expect(model.inspect(at).history).toEqual([]);
});
it("rejects a changed offer and stale unprocessed evidence", () => {
  const { model, offer, source, event, at } = sportsRehearsal();
  expect(() =>
    entitlementRehearsal(
      { ...offer, revision: offer.revision + 1 },
      source,
      event.attemptId,
      event.sessionId,
    ),
  ).toThrow();
  expect(model.provision(event, at + offer.durationMs)).toBe("REJECTED");
});
it.each([false, true])(
  "cancels before or after provision (provisioned=%s)",
  (active) => {
    const { model, event, at } = sportsRehearsal();
    if (active) model.provision(event, at);
    expect(model.decide("fixture-reviewer", "CANCELLED", at + 1)).toBe(true);
    expect(model.provision(event, at + 2)).toBe(active ? "REPLAY" : "REJECTED");
    expect(model.inspect(at + 2).status).toBe("CANCELLED");
    expect(
      model.permits(event.customer, event.orderId, "desk-analysis", at + 2),
    ).toBe(false);
  },
);
it("suspends, reinstates, expires and revokes without rewriting evidence", () => {
  const { model, event, at, offer } = sportsRehearsal();
  model.provision(event, at);
  expect(model.decide(event.customer, "SUSPENDED", at + 1)).toBe(false);
  expect(model.decide("fixture-reviewer", "SUSPENDED", at + 1)).toBe(true);
  expect(
    model.permits(event.customer, event.orderId, "desk-analysis", at + 1),
  ).toBe(false);
  expect(model.decide("fixture-reviewer", "ACTIVE", at + 2)).toBe(true);
  expect(
    model.permits(event.customer, event.orderId, "desk-analysis", at + 2),
  ).toBe(true);
  const expired = at + offer.durationMs;
  expect(model.inspect(expired).status).toBe("EXPIRED");
  expect(
    model.permits(event.customer, event.orderId, "desk-analysis", expired),
  ).toBe(false);
  expect(model.decide("fixture-reviewer", "REVOKED", expired)).toBe(true);
  expect(
    model.permits(event.customer, event.orderId, "desk-analysis", expired),
  ).toBe(false);
  expect(model.inspect(expired).history.map((row) => row.ref)).toContain(
    event.eventId,
  );
  expect(
    model
      .inspect(expired)
      .reconciliation.lineage.rows.find((row) => row.category === "capture")
      ?.status,
  ).toBe("MATCHED");
});
