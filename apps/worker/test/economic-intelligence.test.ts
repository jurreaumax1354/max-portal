import { env } from "cloudflare:test";
import { beforeEach, expect, it } from "vitest";
import { economicReport } from "../src/economic-intelligence";

const db = (env as unknown as { OTHER_DB: D1Database }).OTHER_DB;
const evidence = { source: "synthetic:training-request", date: "2026-01-01" };
const virtual = { environment: "virtual", geography: "GB" };
function fixture() {
  return {
    mode: "synthetic",
    demands: [
      {
        ...virtual,
        id: "d",
        industry: "education",
        market: "training",
        segment: "schools",
        need: "Interactive lesson",
        basis: "observed",
        validation: "validated",
        evidence,
      },
    ],
    capabilities: [
      {
        environment: "virtual",
        id: "c",
        domain: "Institute",
        owner: "synthetic:studio",
        kind: "immersive",
        maturity: "operational",
        ready: true,
        evidence: {
          ...evidence,
          environment: "virtual",
          source: "synthetic:lesson-demo",
        },
      },
    ],
    supplies: [
      {
        ...virtual,
        id: "s",
        capabilityId: "c",
        asset: "lesson",
        available: true,
        externalSupply: [],
        dependencies: ["hosting"],
        missingPartners: [],
        constraints: [],
        productionCapacity: 1,
        deliveryCapacity: 1,
        evidence: {
          ...evidence,
          environment: "virtual",
          source: "synthetic:hosting",
        },
      },
    ],
    channels: [
      {
        ...virtual,
        id: "ch",
        type: "marketplace",
        relationship: "operational",
        network: "MAX",
        licence: "single",
        delivery: "download",
        fulfillmentCapacity: 1,
        evidence: {
          ...evidence,
          environment: "virtual",
          source: "synthetic:catalogue",
        },
      },
    ],
    opportunities: [
      {
        id: "opp",
        demandId: "d",
        capabilityId: "c",
        supplyId: "s",
        channelId: "ch",
        units: 1,
        owner: "synthetic:lead",
        offerId: "offer",
        developmentRequired: [],
        qualification: evidence,
        marketplace: { productId: "lesson", creatorId: "studio", orderId: "o" },
      },
    ],
  };
}

// Disposable projections only, no migrations, customer data or payment calls.
beforeEach(async () => {
  await db.exec(`DROP TABLE IF EXISTS marketplace_orders;
DROP TABLE IF EXISTS marketplace_releases;
CREATE TABLE marketplace_releases(id,slug,product_id,creator_id,price_minor,currency,withdrawn_at,artifact,digest,download_ref);
CREATE TABLE marketplace_orders(id,release_id,price_minor,currency,status,created_at);
INSERT INTO marketplace_releases VALUES ('offer','lesson-one','lesson','studio',500,'GBP',NULL,'file','digest','ref');
INSERT INTO marketplace_orders VALUES ('o','offer',400,'GBP','paid','2026-01-02');`);
});

it("connects a synthetic opportunity to the catalogue and preserves historical order terms", async () => {
  const report = await economicReport(db, fixture());
  expect(report).toMatchObject({
    mode: "synthetic",
    traces: [
      {
        gap: "matched",
        qualified: true,
        handoff: { path: "/product/lesson-one" },
        outcome: { paidMinor: 400, recognizedRevenue: null, collections: null },
      },
    ],
  });
  await db.exec(
    "UPDATE marketplace_orders SET status='refunded'; UPDATE marketplace_releases SET withdrawn_at='2026-02-01';",
  );
  expect((await economicReport(db, fixture())).traces[0]).toMatchObject({
    handoff: null,
    outcome: { paidMinor: 0, refundedMinor: 400 },
  });
});

it("rejects cross-extension double attribution and unrelated orders", async () => {
  const f = fixture();
  f.opportunities.push({
    ...f.opportunities[0],
    id: "other",
    owner: "another-extension",
  });
  await expect(economicReport(db, f)).rejects.toThrow("attribution");
  await db.exec("UPDATE marketplace_orders SET release_id='other'");
  await expect(economicReport(db, fixture())).rejects.toThrow("attribution");
});

it("does not treat simulation as physical capacity or shipment", async () => {
  const f = fixture();
  const { marketplace, ...o } = f.opportunities[0];
  const physical = { environment: "physical", geography: "KE" };
  const local = {
    ...f,
    opportunities: [{ ...o, offerId: "print" }],
    demands: [{ ...f.demands[0], ...physical, need: "Printed lesson" }],
    channels: [
      {
        ...f.channels[0],
        ...physical,
        type: "partner",
        network: "synthetic:printer",
        delivery: "shipping",
        evidence: {
          ...evidence,
          environment: "physical",
          source: "synthetic:shipping",
        },
      },
    ],
  };
  expect((await economicReport(db, local)).traces[0]).toMatchObject({
    gap: "none",
    handoff: null,
  });
  local.capabilities = [
    {
      ...f.capabilities[0],
      environment: "physical",
      kind: "physical",
      evidence: {
        ...evidence,
        environment: "physical",
        source: "synthetic:printing",
      },
    },
  ];
  expect((await economicReport(db, local)).traces[0].gap).toBe("partial");
  local.supplies = [
    {
      ...f.supplies[0],
      ...physical,
      asset: "paper",
      dependencies: [],
      evidence: {
        ...evidence,
        environment: "physical",
        source: "synthetic:stock",
      },
    },
  ];
  expect((await economicReport(db, local)).traces[0]).toMatchObject({
    gap: "matched",
    handoff: { offerId: "print", path: null },
    outcome: null,
  });
});

it("blocks unsupported demand, non-operational channels and previews", async () => {
  const f = fixture();
  f.demands[0].basis = "hypothetical";
  f.channels[0].relationship = "agreed";
  expect((await economicReport(db, f)).traces[0].blockers).toEqual([
    "Demand not validated",
    "Channel not ready",
  ]);
  await db.exec("UPDATE marketplace_releases SET artifact='sample-only'");
  await expect(economicReport(db, fixture())).rejects.toThrow("attribution");
});

it("rejects claimed readiness for concepts and unsupported estimates", async () => {
  const f = fixture();
  f.capabilities[0].maturity = "concept";
  await expect(economicReport(db, f)).rejects.toThrow("Non-operational");
  await expect(
    economicReport(db, {
      ...fixture(),
      demands: [
        { ...f.demands[0], potentialMarket: { minor: 1, currency: "GBP" } },
      ],
    }),
  ).rejects.toThrow();
});

it("holds all competing handoffs without assigning priority by input order", async () => {
  const f = fixture();
  const { orderId, ...identity } = f.opportunities[0].marketplace;
  const next = { ...f.opportunities[0], id: "second", marketplace: identity };
  const report = await economicReport(db, {
    ...f,
    opportunities: [...f.opportunities, next],
  });
  expect(report.traces.map((t) => t.handoff)).toEqual([null, null]);
  expect(report.traces[1].blockers).toContain("Capacity allocation required");
});

it("rejects virtual evidence relabelled as physical stock", async () => {
  const f = fixture();
  f.supplies[0].environment = "physical";
  await expect(economicReport(db, f)).rejects.toThrow(
    "Delivery evidence mismatch",
  );
});

it("holds local-review handoffs while retaining stored catalogue and historical order terms", async () => {
  const input = fixture();
  const {
    traces: [trace],
  } = await economicReport(db, { ...input, mode: "local-review" });
  expect(trace).toMatchObject({
    gap: "matched",
    qualified: false,
    handoff: null,
    blockers: ["Authoritative commercial qualification required"],
    release: { creator_id: "studio", price_minor: 500, currency: "GBP" },
    outcome: {
      order: { id: "o", status: "paid", price_minor: 400 },
      paidMinor: 400,
      collections: null,
      recognizedRevenue: null,
    },
  });
});

it("rejects caller-supplied creator and offer terms", async () => {
  const input = fixture();
  input.opportunities[0].marketplace.creatorId = "unrelated";
  await expect(economicReport(db, input)).rejects.toThrow(
    "Marketplace identity mismatch",
  );
  const f = fixture();
  f.opportunities[0].marketplace = {
    ...f.opportunities[0].marketplace,
    ...{ priceMinor: 1, currency: "USD" },
  };
  await expect(economicReport(db, f)).rejects.toThrow(/unrecognized/i);
});
