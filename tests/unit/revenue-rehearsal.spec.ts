import { describe, expect, it } from "vitest";
import fixture from "../fixtures/revenue-matrix.json";
import { assessMatrix } from "../../portal-os/revenue-matrix";
import { checkCommercialDelegation } from "../../icvs/mmos/revenue-authority";
import { revenueRehearsal } from "../../icvs/mmos/revenue-rehearsal";

const now = 1800000000001;
const selection = {
  demandId: "learning-demand", capabilityId: "workshop", channelId: "storefront", consent: true,
};

describe("MAX revenue rehearsal", () => {
  it("qualifies only exact category and market matches and leaves revenue unknown", () => {
    const report = revenueRehearsal(fixture, now, selection);
    expect(report.brief).toMatchObject({ demandSignals: 2, readyForReview: 1, actualRevenue: null });
    expect(report.opportunities[1]).toMatchObject({
      status: "held", blockers: ["No capability for this category and market"],
    });
    expect(report.clientJourney).toMatchObject({
      orders: 1, converted: 1, audience: 1,
      finance: {
        currency: "CAD", capturedMinor: 1200, bankMatchedMinor: null,
        close: "held", deliveryCheck: "verified",
        issues: expect.arrayContaining(["Missing provider settlement", "Missing payout"]),
      },
      history: expect.arrayContaining([expect.objectContaining({ action: "resolve", department: "D09" })]),
    });
  });

  it("does not treat stale rights, future channel evidence, or capacity shortfall as readiness", () => {
    const input = structuredClone(fixture);
    input.capabilities[0].rights.observedAt = 1;
    input.capabilities[0].availableUnits = 0;
    for (const channel of input.channels) channel.review.observedAt = now + 1;
    const [first] = assessMatrix(input, now);
    expect(first.status).toBe("held");
    expect(first.matches[0].blockers).toEqual([
      "Refresh rights evidence", "Insufficient capacity", "No current channel review",
    ]);
    expect(() => revenueRehearsal(input, now, selection)).toThrow("qualified match");
    expect(() => revenueRehearsal(fixture, fixture.capabilities[0].quote.expiresAt, selection)).toThrow("qualified match");
  });

  it("rejects ambiguous IDs, misrouted channels, and invalid minor units at intake", () => {
    expect(() => assessMatrix({ ...fixture, demand: [...fixture.demand, fixture.demand[0]] }, now)).toThrow("Duplicate");
    expect(() => assessMatrix({ ...fixture, channels: [{ ...fixture.channels[0], market: "GB" }] }, now)).toThrow("market");
    const input = structuredClone(fixture);
    input.capabilities[0].quote.priceMinor = 4.2;
    expect(() => assessMatrix(input, now)).toThrow("Invalid matrix number");
  });

  it("keeps the partner at proposal and suppresses orders without consent", () => {
    const partner = revenueRehearsal(fixture, now, { ...selection, channelId: "distributor" });
    expect(partner.clientJourney).toMatchObject({
      disposition: "Founder agreement decision required",
      partnerships: [["distributor", "proposal"]], orders: 0, finance: null,
    });
    const suppressed = revenueRehearsal(fixture, now, { ...selection, consent: false });
    expect(suppressed.clientJourney).toMatchObject({
      disposition: "Suppressed by consent", orders: 0, audience: 0, finance: null,
    });
  });

  it("distinguishes free fixture orders from a capture or verified delivery", () => {
    const input = structuredClone(fixture);
    input.capabilities[0].quote.priceMinor = 0;
    expect(revenueRehearsal(input, now, selection).clientJourney).toMatchObject({
      orders: 1, disposition: "Free order; check delivery separately", finance: null,
    });
  });
});

describe("commercial delegation boundary", () => {
  const principal = { id: "icv-d05", unit: "D05", qualification: { ref: "training", expiresAt: now + 2 } };
  const request = { action: "campaign-draft", scope: "learning-demand" } as const;
  const grant = { ...request, id: "grant-1", principalId: principal.id, validFrom: now, expiresAt: now + 1, revoked: false };

  it("requires a role match, a current qualification, and a current grant for the exact action and scope", () => {
    expect(checkCommercialDelegation(principal, grant, request, now)).toBe("within-routine-scope");
    expect(checkCommercialDelegation({ ...principal, unit: "D01" }, grant, request, now)).toBe("denied");
    expect(checkCommercialDelegation(principal, grant, { ...request, scope: "other" }, now)).toBe("grant-required");
    expect(checkCommercialDelegation({ ...principal, id: "icv-other" }, grant, request, now)).toBe("grant-required");
    expect(checkCommercialDelegation(principal, { ...grant, revoked: true }, request, now)).toBe("grant-required");
    expect(checkCommercialDelegation(principal, grant, request, now - 1)).toBe("grant-required");
    expect(checkCommercialDelegation(principal, grant, request, now + 1)).toBe("grant-required");
    expect(checkCommercialDelegation(principal, grant, request, now + 2)).toBe("qualification-required");
  });

  it("does not grant ICVs reserved authority even with a valid routine grant", () => {
    for (const action of ["launch", "commit-terms", "spend", "move-funds", "contact-externally"] as const)
      expect(checkCommercialDelegation(principal, grant, { ...request, action }, now)).toBe("founder-required");
  });
});

describe("order evidence across commerce, fulfillment and finance", () => {
  it.each([
    ["matched", "matched", 1200, 0],
    ["in-transit", "held", null, null],
    ["mismatch", "held", null, 1],
  ] as const)("reconciles %s without recognizing revenue", (settlement, close, bankMatchedMinor, discrepancyMinor) => {
    const report = revenueRehearsal(fixture, now, { ...selection, settlement });
    expect(report.brief.actualRevenue).toBeNull();
    expect(report.clientJourney).toMatchObject({
      attribution: { demandId: selection.demandId, channelId: "storefront", release: "fixture-workshop" },
      finance: { close, bankMatchedMinor, discrepancyMinor, payoutMinor: 1200 },
      support: { resolved: true, owner: "D09" },
    });
  });

  it("keeps the original case deadline and escalates bad delivery even when the bank matches", () => {
    const report = revenueRehearsal(fixture, now, { ...selection, settlement: "matched", deliveryDigest: "b".repeat(64) });
    expect(report.clientJourney).toMatchObject({
      finance: { close: "matched", deliveryCheck: "failed" },
      support: { resolved: false, owner: "D15", dueAt: fixture.capabilities[0].quote.expiresAt },
    });
    expect(report.clientJourney?.history.at(-1)?.action).toBe("route:D15");
  });
});
