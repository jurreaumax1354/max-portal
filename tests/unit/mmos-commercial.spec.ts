import { describe, expect, it } from "vitest";
import {
  commercialRehearsal,
  commercialScenario,
} from "../../icvs/mmos/commercial";

const offer = {
  operationId: "test",
  digest: "digest",
  version: "v1",
  terms: "terms",
  priceMinor: 1200,
  currency: "USD",
  expires: 100,
};
function setup() {
  const desk = commercialRehearsal(offer);
  let at = 0;
  const act = (department: string, actor = department) => ({
    department,
    actor,
    at: ++at,
    evidence: "evt-" + at,
  });
  desk.reviewRelease(act("D03"), "rights", "qa");
  desk.approveOffer(act("D04"), "v1");
  desk.consent(act("D06"), "A", true);
  desk.qualify(act("D07"), "A");
  return { desk, act };
}

describe("synthetic commercial operations", () => {
  it("enforces campaign budget, independent review, opt-out and expiry", () => {
    const { desk, act } = setup();
    desk.plan(act("D05"), 10, 500, "study");
    expect(() => desk.reviewCampaign(act("D15", "D05"), 600)).toThrow();
    expect(() => desk.reviewCampaign(act("D15"), 499)).toThrow();
    expect(desk.report(10).audience).toBe(0);
    desk.reviewCampaign(act("D15"), 500);
    expect(desk.report(10).audience).toBe(1);
    expect(desk.report(100).audience).toBe(0);
    desk.consent(act("D06"), "A", false);
    expect(desk.report(11).audience).toBe(0);
    expect(() => desk.observeOrder(act("D10"), "order", "A", offer)).toThrow();
  });

  it("rejects price drift and duplicate order attribution", () => {
    const { desk, act } = setup();
    expect(() =>
      desk.observeOrder(act("D10"), "order", "A", { ...offer, priceMinor: 1 }),
    ).toThrow();
    desk.observeOrder(act("D10"), "order", "A", offer);
    expect(() => desk.observeOrder(act("D10"), "order", "A", offer)).toThrow();
    expect(desk.report(10)).toMatchObject({
      orders: 1,
      converted: 1,
      synthetic: true,
    });
  });

  it("links case to owner, preserves SLA on specialist escalation, and records closure and feedback", () => {
    const { desk, act } = setup();
    desk.observeOrder(act("D10"), "order", "A", offer);
    expect(() => desk.open(act("D09"), "case", "order", "B", 10)).toThrow();
    desk.open(act("D09"), "case", "order", "A", 10);
    desk.update(act("D09"), "case", "D11");
    expect(() => desk.update(act("D09"), "case", "resolve")).toThrow();
    expect(desk.report(10).overdue).toEqual(["D11 overdue case case"]);
    desk.update(act("D11"), "case", "D09");
    desk.update(act("D09"), "case", "draft");
    desk.update(act("D09"), "case", "resolve");
    desk.update(act("D09"), "case", "feedback");
    expect(desk.report(20).overdue).toEqual([]);
    expect(
      desk
        .report(20)
        .history.slice(-3)
        .map((x) => x.action),
    ).toEqual(["draft", "resolve", "feedback"]);
    expect(() => desk.update(act("D09"), "case", "resolve")).toThrow();
    expect(commercialScenario().exceptions).toHaveLength(1);
  });

  it("requires separate reserved review for initial and renewed agreements", () => {
    const { desk, act } = setup();
    const partner = (state: Parameters<typeof desk.partner>[2]) =>
      desk.partner(act("D08"), "P", state);
    partner("prospect");
    partner("qualified");
    partner("proposal");
    expect(() => partner("agreement-reviewed")).toThrow();
    expect(() => desk.partner(act("D01"), "P", "agreement-reviewed")).toThrow();
    desk.partner(act("D01", "MAX"), "P", "agreement-reviewed");
    partner("onboarded");
    partner("renewal");
    expect(() => partner("onboarded")).toThrow();
    partner("terminated");
    expect(desk.report(20).partnerships).toEqual([["P", "terminated"]]);
  });
});
