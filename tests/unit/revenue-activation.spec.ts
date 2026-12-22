import { describe, expect, test } from "vitest";
import matrix from "../fixtures/revenue-matrix.json";
import { activationInventory, economicScenario } from "../../portal-os/revenue-activation";

const asOf = 1800000000000;
const record = { ref: "fixture-review", observedAt: asOf };
const offering = {
  id: "workshop-fixture", project: "fixture-project", kind: "service", readiness: "AVAILABLE_NOW",
  demandId: "learning-demand", capabilityId: "workshop", channelId: "storefront", ownerId: "fixture-owner",
  owner: record, asset: record, supply: record, fulfillment: record,
  variableCost: { minor: 500, currency: "CAD", evidence: record }, reuseEvidence: record,
  deliveryDays: 2, additionalWork: 0,
  catalogue: { slug: "fixture-workshop", operationId: "fixture-workshop", version: "v1",
    status: "published", priceMinor: 1200, currency: "CAD", evidence: record },
};

describe("local commercial activation", () => {
  test("synthetic ranking preserves the catalogue trace without asserting eligibility or revenue", () => {
    const result = activationInventory({ mode: "synthetic", matrix, offerings: [
      { ...offering, id: "stale", catalogue: { ...offering.catalogue, status: "withdrawn" }, ownerId: null },
      offering,
      { ...offering, id: "unmatched", demandId: "missing-market", readiness: "REQUIRES_CAPABILITY" },
    ] }, asOf);
    expect(result.offerings.map(o => o.id)).toEqual(["workshop-fixture", "stale", "unmatched"]);
    expect(result.offerings[0]).toMatchObject({ classification: "NEAR_READY", unitContributionMinor: 700,
      trace: { demand: { ref: "fixture-interviews" }, distribution: { ref: "fixture-channel-check" } } });
    expect(result.offerings[1]?.blockers).toContain("Missing accountable owner");
    expect(result.offerings[2]?.classification).toBe("BUILD_TO_DEMAND");
    expect(result.financialStatus.recognizedRevenue).toBeNull();
  });

  test("holds mispriced, future and missing inputs during evidence intake", () => {
    const result = activationInventory({ mode: "evidence-intake", matrix, offerings: [
      { ...offering, fulfillment: { ...record, observedAt: asOf + 1 },
        catalogue: { ...offering.catalogue, priceMinor: 1 } },
    ] }, asOf);
    expect(result.offerings[0]?.blockers).toEqual(expect.arrayContaining(["Refresh fulfillment evidence",
      "Catalogue release or price does not match the qualified offer"]));
    expect(result.offerings[0]?.classification).toBe("NEAR_READY");
    expect(result.launchAuthority).toBe("founder-required");
    expect(() => activationInventory({ mode: "synthetic", matrix, offerings: [offering, offering] }, asOf))
      .toThrow("Duplicate offering ID");
  });
});

describe("scenario accounting", () => {
  const line = { allocation: "sale-1", buyer: "external", offering: "workshop", source: record,
    tam: 100, sam: 40, som: 5, capacity: 7, priceMinor: 1200, variableCostMinor: 500,
    intermediateCostMinor: 200, fixedOperatingCostMinor: 1000, fixedIntermediateCostMinor: 400, capitalMinor: 900 };
  const scenario = { id: "fixture", currency: "CAD", horizon: "near", assumption: record, confidence: "low" };
  test("keeps capital, contribution, operating balance and direct value added distinct", () => {
    expect(economicScenario({ ...scenario, lines: [line, { ...line, allocation: "internal", buyer: "inter-max" }] }))
      .toMatchObject({ projectedExternalSales: 6000, projectedExternalContribution: 3500,
        projectedExternalOperatingBalance: 2500, projectedCapitalRequirements: 900,
        projectedDirectValueAdded: 4600, excludedInternalAllocations: 1, actualRevenue: null });
  });
  test("rejects duplicate sale allocations, overcapacity and impossible intermediate costs", () => {
    expect(() => economicScenario({ ...scenario, lines: [line, line] })).toThrow("Duplicate sale allocation");
    expect(() => economicScenario({ ...scenario, lines: [{ ...line, capacity: 1 }] })).toThrow("market or capacity");
    expect(() => economicScenario({ ...scenario, lines: [{ ...line, fixedIntermediateCostMinor: 1100 }] }))
      .toThrow("Fixed intermediate inputs");
  });
});

test("evidence intake requires a reviewed, release-bound checklist; fixtures cannot qualify", () => {
  const gates = Object.fromEntries(["owner", "release", "rights", "demand", "distribution", "delivery",
    "quote", "marketplace", "attribution"].map(gate => [gate, { status: "VERIFIED",
    evidence: { ...record, ref: "fixture-source" }, review: record }]));
  const complete = { ...offering, catalogue: { ...offering.catalogue, releaseId: "fixture-123", creator: "fixture-studio" },
    qualification: { releaseId: "fixture-123", ownerId: "fixture-owner", creator: "fixture-studio",
      project: "fixture-project", operationId: "fixture-workshop", digest: "a".repeat(64), version: "v1",
      listing: { slug: "fixture-workshop", priceMinor: 1200, currency: "CAD" }, gates } };
  const assess = (entry: unknown, mode = "evidence-intake") =>
    activationInventory({ mode, matrix, offerings: [entry] }, asOf).offerings[0]!;
  expect(assess(complete).classification).toBe("SELLABLE_NOW");
  const draft = assess({ ...complete, catalogue: { ...complete.catalogue, status: "unpublished" } });
  expect(draft.qualification.requirements).toHaveLength(9);
  expect(draft.blockers).toContain("Current published release evidence required");
  expect(draft.classification).not.toBe("SELLABLE_NOW");
  expect(assess(complete, "synthetic").classification).toBe("NEAR_READY");
  expect(assess({ ...complete, qualification: { ...complete.qualification, ownerId: "another-owner" } })
    .qualification.requirements.find(g => g.gate === "rights")?.disposition).toBe("PARTIAL");
  expect(assess({ ...complete, qualification: { ...complete.qualification, releaseId: "wrong-release",
    gates: { ...gates, rights: undefined } } }).blockers).toEqual(expect.arrayContaining([
      "Release qualification: marketplace — PARTIAL", "Release qualification: rights — MISSING",
    ]));
});
