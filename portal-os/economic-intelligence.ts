import { z } from "zod";

const text = z.string().trim().min(1).max(500);
const environment = z.enum(["virtual", "physical"]);
const evidence = z.strictObject({ source: text, date: z.iso.date() });
const deliveryEvidence = evidence.extend({ environment });
const amount = z.int().nonnegative();
const currency = z.string().regex(/^[A-Z]{3}$/);
const estimate = z.strictObject({ minor: amount, currency, evidence });
const notes = z.array(text).max(50);

const demand = z.strictObject({
  id: text,
  industry: text,
  market: text,
  geography: text,
  segment: text,
  need: text,
  environment,
  evidence,
  basis: z.enum(["observed", "researched", "inferred", "hypothetical"]),
  validation: z.enum(["unverified", "validated", "rejected"]),
  potentialMarket: estimate.optional(),
});
const capability = z
  .strictObject({
    id: text,
    domain: text,
    owner: text,
    environment,
    evidence: deliveryEvidence,
    kind: z.enum([
      "extension",
      "project",
      "product",
      "service",
      "software",
      "technology",
      "research",
      "ip",
      "creative",
      "cultural",
      "immersive",
      "physical",
      "human",
      "icv",
    ]),
    maturity: z.enum(["concept", "prototype", "operational"]),
    ready: z.boolean(),
  })
  .refine(
    (c) => !c.ready || c.maturity === "operational",
    "Non-operational capability cannot be ready",
  );

const supply = z.strictObject({
  id: text,
  capabilityId: text,
  environment,
  geography: text,
  evidence: deliveryEvidence,
  asset: text,
  externalSupply: notes,
  dependencies: notes,
  missingPartners: notes,
  constraints: notes,
  available: z.boolean(),
  productionCapacity: amount,
  deliveryCapacity: amount,
  readyBy: z.strictObject({ date: z.iso.date(), evidence }).optional(),
});
const channel = z
  .strictObject({
    id: text,
    environment,
    geography: text,
    evidence: deliveryEvidence,
    type: z.enum(["marketplace", "digital", "physical", "platform", "partner"]),
    relationship: z.enum([
      "planned",
      "researched",
      "contacted",
      "agreed",
      "operational",
    ]),
    network: text,
    licence: text,
    delivery: text,
    fulfillmentCapacity: amount,
  })
  .refine((c) =>
    c.environment === "physical"
      ? !["marketplace", "digital"].includes(c.type)
      : c.type !== "physical",
  );

const opportunity = z.strictObject({
  id: text,
  demandId: text,
  capabilityId: text.optional(),
  supplyId: text.optional(),
  channelId: text.optional(),
  owner: text,
  offerId: text,
  units: z.int().positive(),
  developmentRequired: notes,
  qualification: evidence.optional(),
  pipeline: estimate.optional(),
  forecast: estimate.optional(),
  marketplace: z
    .strictObject({
      productId: text,
      creatorId: text,
      orderId: text.optional(),
    })
    .optional(),
});
const records = <T extends { id: string }>(schema: z.ZodType<T>) =>
  z
    .array(schema)
    .max(500)
    .refine(
      (rows) => new Set(rows.map((r) => r.id)).size === rows.length,
      "Duplicate ID",
    );

export const economicSnapshot = z.strictObject({
  mode: z.enum(["synthetic", "local-review"]),
  demands: records(demand),
  capabilities: records(capability),
  supplies: records(supply),
  channels: records(channel),
  opportunities: records(opportunity).refine(
    (rows) => rows.length <= 20,
    "Review at most 20 opportunities per snapshot",
  ),
});
type Snapshot = z.infer<typeof economicSnapshot>;

function lookup<T extends { id: string }>(rows: T[], id: string | undefined) {
  if (!id) return;
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error("Unknown economic record");
  return row;
}

// One snapshot per capacity period. A unit is one deliverable of the linked capability.
export function assess(
  snapshot: Snapshot,
  o: Snapshot["opportunities"][number],
) {
  const d = lookup(snapshot.demands, o.demandId)!;
  const c = lookup(snapshot.capabilities, o.capabilityId);
  const s = lookup(snapshot.supplies, o.supplyId);
  const channel = lookup(snapshot.channels, o.channelId);
  if (s && s.capabilityId !== c?.id) throw new Error("Supply mismatch");
  const blockers: string[] = [];
  for (const item of [c, s, channel]) {
    if (item && item.evidence.environment !== item.environment)
      throw new Error("Delivery evidence mismatch");
  }
  if (!c || c.environment !== d.environment || !c.ready)
    blockers.push("Capability not ready");
  if (
    !s ||
    s.environment !== d.environment ||
    s.geography !== d.geography ||
    !s.available ||
    Math.min(s.productionCapacity, s.deliveryCapacity) < o.units
  )
    blockers.push("Supply unavailable");
  if (s) blockers.push(...s.constraints, ...s.missingPartners);
  blockers.push(...o.developmentRequired);
  const gap =
    !c || c.environment !== d.environment || c.maturity === "concept"
      ? "none"
      : blockers.length
        ? "partial"
        : "matched";
  if (
    d.validation !== "validated" ||
    !["observed", "researched"].includes(d.basis)
  )
    blockers.push("Demand not validated");
  if (!o.qualification) blockers.push("Commercial review missing");
  if (
    !channel ||
    channel.environment !== d.environment ||
    channel.geography !== d.geography ||
    channel.relationship !== "operational" ||
    channel.fulfillmentCapacity < o.units
  )
    blockers.push("Channel not ready");
  return {
    demand: d,
    capability: c,
    supply: s,
    gap,
    blockers,
    opportunity: o,
    channel,
  };
}

// Hold contested handoffs for allocation; input order must not decide priority.
export function checkSharedCapacity(traces: ReturnType<typeof assess>[]) {
  const candidates = traces.filter((t) => !t.blockers.length);
  for (const trace of candidates) {
    const supply = trace.supply!;
    const channel = trace.channel!;
    let available = Math.min(
      supply.productionCapacity,
      supply.deliveryCapacity,
    );
    let slots = channel.fulfillmentCapacity;
    for (const other of candidates) {
      if (other.supply?.id === supply.id) available -= other.opportunity.units;
      if (other.channel?.id === channel.id) slots -= other.opportunity.units;
    }
    if (available < 0 || slots < 0)
      trace.blockers.push("Capacity allocation required");
  }
}

export const releaseProjection = z.strictObject({
  id: text,
  slug: z.string().regex(/^[a-z0-9-]+$/),
  product_id: text,
  creator_id: text,
  price_minor: amount,
  currency,
  withdrawn_at: text.nullable(),
  preview: z.union([z.literal(0), z.literal(1)]),
});
export const orderProjection = z.strictObject({
  id: text,
  release_id: text,
  price_minor: amount,
  currency,
  status: z.enum(["pending", "failed", "paid", "refunded"]),
  created_at: text,
});

// Current order state only, following /api/revenue. Never add snapshots together.
export function feedback(order: z.infer<typeof orderProjection>) {
  return {
    order,
    paidMinor: order.status === "paid" ? order.price_minor : 0,
    refundedMinor: order.status === "refunded" ? order.price_minor : 0,
    bookings: null,
    collections: null,
    recognizedRevenue: null,
    costs: null,
    margins: null,
    fulfillment: null,
    retention: null,
  };
}
