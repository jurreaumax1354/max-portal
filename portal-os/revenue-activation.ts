import { assessMatrix } from "./revenue-matrix";

const kinds = ["physical", "digital", "licensing", "software", "service", "research", "artwork", "experience", "other"] as const;
const states = ["AVAILABLE_NOW", "IN_DEVELOPMENT", "REQUIRES_CAPABILITY", "REQUIRES_EXTERNAL_SUPPLY", "PROPOSED"] as const;
const ageLimit = 30 * 24 * 60 * 60 * 1000;

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected a record");
  return value as Record<string, unknown>;
}
function reference(value: unknown) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,159}$/.test(value))
    throw new Error("Invalid activation reference");
  return value;
}
function number(value: unknown, min = 0): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min) throw new Error("Invalid activation number");
  return value;
}
function list(value: unknown) {
  if (!Array.isArray(value) || value.length > 250) throw new Error("Expected at most 250 activation records");
  return value as unknown[];
}
function choice<T extends string>(value: unknown, allowed: readonly T[]): T {
  const match = allowed.find(entry => entry === value);
  if (!match) throw new Error("Invalid activation classification");
  return match;
}
function evidence(value: unknown) {
  const e = object(value);
  return { ref: reference(e.ref), observedAt: number(e.observedAt, 1) };
}
function moneyProduct(units: number, amount: number) {
  const total = units * amount;
  if (!Number.isSafeInteger(total)) throw new Error("Projection exceeds safe integer range");
  return total;
}

export const qualificationGates = ["owner", "release", "rights", "demand", "distribution", "delivery",
  "quote", "marketplace", "attribution"] as const;

export function releaseQualification(value: unknown, asOf: number, mode: string, expected: {
  operationId?: string; version?: string; digest?: string; ownerId: string | null;
  slug?: string; releaseId?: string; priceMinor?: number; currency?: string;
  project: string; creator?: string; marketplace: boolean;
}) {
  const packet = value == null ? null : object(value);
  const release = packet ? {
    id: reference(packet.releaseId),
    digest: reference(packet.digest),
    operationId: reference(packet.operationId),
    version: reference(packet.version),
    ownerId: reference(packet.ownerId),
    creator: reference(packet.creator),
    project: reference(packet.project),
  } : null;
  const matchesRelease = !!release && release.digest === expected.digest &&
    release.operationId === expected.operationId && release.version === expected.version &&
    release.ownerId === expected.ownerId && release.project === expected.project;
  const listing = packet?.listing == null ? null : object(packet.listing);
  const matchesListing = !!listing && matchesRelease && listing.slug === expected.slug &&
    release.id === expected.releaseId && expected.creator === release.creator &&
    listing.priceMinor === expected.priceMinor && listing.currency === expected.currency;
  const gates = packet ? object(packet.gates) : {};
  if (Object.keys(gates).some(key => !qualificationGates.some(gate => gate === key)))
    throw new Error("Unknown release qualification gate");
  const requirements = qualificationGates.map(gate => {
    const row = gates[gate] == null ? null : object(gates[gate]);
    const status = row ? choice(row.status, ["VERIFIED", "PARTIAL", "MISSING", "BLOCKED", "NOT APPLICABLE"] as const) : "MISSING";
    const source = row?.evidence == null ? null : evidence(row.evidence);
    const review = row?.review == null ? null : evidence(row.review);
    const applicable = gate !== "marketplace" || expected.marketplace;
    const fresh = (at: number) => at <= asOf && asOf - at <= ageLimit;
    let disposition = status;
    if (!applicable && !row) disposition = "NOT APPLICABLE";
    else if (status === "NOT APPLICABLE" && applicable) disposition = "BLOCKED";
    else if (status === "VERIFIED" && (mode === "synthetic" || !source || !review || !fresh(source.observedAt) ||
      !fresh(review.observedAt) || review.observedAt < source.observedAt || review.ref === source.ref ||
      !matchesRelease || (expected.marketplace && (gate === "marketplace" || gate === "attribution") && !matchesListing)))
      disposition = "PARTIAL";
    return { gate, disposition, source, review };
  });
  return { release, matchesRelease, matchesListing, requirements, evidenceScope: "supplied-records-only",
    reviewRequired: ["accountable-owner", "distribution-rights", "commercial-quote", "public-release", "fulfillment"] };
}

/** Planning only. Evidence references are supplied inputs, never approvals or proof of sale. */
export function activationInventory(input: unknown, asOf: number) {
  const packet = object(input);
  const mode = choice(packet.mode, ["synthetic", "evidence-intake"] as const);
  const matrix = assessMatrix(packet.matrix, asOf);
  const seen = new Set<string>();
  const current = (time: number) => time <= asOf && asOf - time <= ageLimit;
  const offerings = list(packet.offerings).map(value => {
    const row = object(value);
    const id = reference(row.id);
    if (seen.has(id)) throw new Error("Duplicate offering ID");
    seen.add(id);
    const kind = choice(row.kind, kinds);
    const readiness = choice(row.readiness, states);
    const project = reference(row.project);
    const demandId = reference(row.demandId);
    const capabilityId = reference(row.capabilityId);
    const channelId = reference(row.channelId);
    const opportunity = matrix.find(item => item.demand.id === demandId);
    const match = opportunity?.matches.find(item => item.capability.id === capabilityId);
    const route = match?.routes.find(item => item.id === channelId);
    const blockers: string[] = [...(match?.blockers ?? ["Missing demand and capability match"]),
      ...(route?.blockers ?? ["Missing distribution channel"])];
    const ownerId = row.ownerId == null ? null : reference(row.ownerId);
    if (!ownerId) blockers.push("Missing accountable owner");
    const refs = Object.fromEntries(["owner", "asset", "supply", "fulfillment"].map(key => {
      if (row[key] == null) {
        blockers.push(`Missing ${key} evidence`);
        return [key, null];
      }
      const record = evidence(row[key]);
      if (!current(record.observedAt)) blockers.push(`Refresh ${key} evidence`);
      return [key, record];
    }));
    let catalogue = null;
    if (route?.kind === "marketplace") {
      if (row.catalogue == null) blockers.push("Missing public release mapping");
      else {
        const release = object(row.catalogue);
        const slug = reference(release.slug);
        if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("Invalid catalogue slug");
        const recorded = evidence(release.evidence);
        const operationId = reference(release.operationId);
        const version = reference(release.version);
        const status = choice(release.status, ["published", "unpublished", "withdrawn"] as const);
        const priceMinor = number(release.priceMinor);
        const currency = reference(release.currency);
        if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Invalid catalogue currency");
        if (status !== "published" || !current(recorded.observedAt))
          blockers.push("Current published release evidence required");
        if (operationId !== match?.capability.release.operationId || version !== match.capability.release.version ||
            priceMinor !== match.capability.quote.priceMinor || currency !== match.capability.quote.currency)
          blockers.push("Catalogue release or price does not match the qualified offer");
        catalogue = { slug, operationId, version, status, priceMinor, currency, evidence: recorded,
          releaseId: release.releaseId == null ? undefined : reference(release.releaseId),
          creator: release.creator == null ? undefined : reference(release.creator) };
      }
    }
    if (readiness !== "AVAILABLE_NOW") blockers.push(`Delivery readiness: ${readiness}`);
    const positivePrice = (match?.capability.quote.priceMinor ?? 0) > 0;
    if (!positivePrice) blockers.push("Positive commercial price required");

    const cost = row.variableCost == null ? null : object(row.variableCost);
    const costEvidence = cost && evidence(cost.evidence);
    const variableMinor = cost && number(cost.minor);
    const quote = match?.capability.quote ?? null;
    const unitContributionMinor = quote && cost && costEvidence && variableMinor !== null &&
      cost.currency === quote.currency && current(costEvidence.observedAt) ? quote.priceMinor - variableMinor : null;
    const deliveryDays = row.deliveryDays == null ? null : number(row.deliveryDays);
    const segment = opportunity?.demand.segment ?? null;
    const additionalWork = row.additionalWork == null ? null : number(row.additionalWork);
    const reusable = row.reuseEvidence == null ? null : evidence(row.reuseEvidence);
    const scores = {
      demand: opportunity && current(opportunity.demand.evidence.observedAt) ? 3 : 0,
      deliverability: readiness === "AVAILABLE_NOW" && ["asset", "supply", "fulfillment"].every(key =>
        refs[key] && current(refs[key]!.observedAt)) ? 3 : 0,
      timeToMarket: deliveryDays === null ? 0 : deliveryDays <= 7 ? 2 : deliveryDays <= 30 ? 1 : 0,
      commercialFeasibility: match && route && !match.blockers.length && !route.blockers.length && positivePrice ? 2 : 0,
      contribution: unitContributionMinor === null ? 0 : unitContributionMinor > 0 ? 1 : 0,
      reuse: reusable && current(reusable.observedAt) ? 1 : 0,
      additionalDevelopment: additionalWork === 0 ? 2 : additionalWork === 1 ? 1 : 0,
    };
    const qualification = releaseQualification(row.qualification, asOf, mode, {
      operationId: match?.capability.release.operationId, version: match?.capability.release.version,
      digest: match?.capability.release.digest, ownerId, project, slug: catalogue?.slug,
      releaseId: catalogue?.releaseId, priceMinor: catalogue?.priceMinor, currency: catalogue?.currency,
      creator: catalogue?.creator, marketplace: route?.kind !== "partner",
    });
    if (mode === "evidence-intake") for (const item of qualification.requirements)
      if (item.disposition !== "VERIFIED" && item.disposition !== "NOT APPLICABLE")
        blockers.push(`Release qualification: ${item.gate} — ${item.disposition}`);
    const evidenceReady = blockers.length === 0;
    const classification = evidenceReady && mode !== "synthetic" ? "SELLABLE_NOW"
      : readiness === "AVAILABLE_NOW" || readiness === "IN_DEVELOPMENT" ? "NEAR_READY"
      : scores.demand && (readiness === "REQUIRES_CAPABILITY" || readiness === "REQUIRES_EXTERNAL_SUPPLY")
        ? "BUILD_TO_DEMAND" : "LONG_TERM_STRATEGIC";
    return { id, kind, project, classification, readiness, evidenceReady, segment, demandId, capabilityId, channelId,
      route: route?.kind ?? null, supplyUnits: match?.capability.availableUnits ?? null,
      demandUnits: opportunity?.demand.requestedUnits ?? null, catalogue, quote, ownerId, refs,
      trace: { demand: opportunity?.demand.evidence ?? null, capability: match?.capability.evidence ?? null,
        rights: match?.capability.rights ?? null, qa: match?.capability.qa ?? null,
        assetDigest: match?.capability.release.digest ?? null, distribution: route?.review ?? null },
      variableCostEvidence: costEvidence, unitContributionMinor, deliveryDays, additionalWork, reuseEvidence: reusable,
      qualification, scores, score: Object.values(scores).reduce((a, b) => a + b, 0),
      blockers: [...blockers, ...(mode === "synthetic" ? ["Synthetic fixture; no commercial eligibility"] : [])] };
  });
  const priority = ["SELLABLE_NOW", "NEAR_READY", "BUILD_TO_DEMAND", "LONG_TERM_STRATEGIC"];
  offerings.sort((a, b) => priority.indexOf(a.classification) - priority.indexOf(b.classification) ||
    b.score - a.score || a.blockers.length - b.blockers.length || a.id.localeCompare(b.id, "en"));
  return { mode, asOf, launchAuthority: "founder-required", offerings,
    financialStatus: { pipelineOpportunities: offerings.length, projectedRevenue: null, forecastRevenue: null,
      bookedOrders: null, collectedPayments: null, recognizedRevenue: null, actualOperatingCosts: null } };
}

/** Unit-based scenario. Each external sale/channel allocation belongs to exactly one line.
 * No portfolio TAM/SAM/SOM totals are produced because market sizes can overlap.
 */
export function economicScenario(input: unknown) {
  const scenario = object(input);
  const currency = reference(scenario.currency);
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Invalid scenario currency");
  const id = reference(scenario.id);
  const horizon = choice(scenario.horizon, ["near", "medium", "long"] as const);
  const assumption = evidence(scenario.assumption);
  const confidence = choice(scenario.confidence, ["low", "medium", "high"] as const);
  const seen = new Set<string>();
  const lines = list(scenario.lines).map(value => {
    const row = object(value);
    const allocation = reference(row.allocation);
    if (seen.has(allocation)) throw new Error("Duplicate sale allocation");
    seen.add(allocation);
    const offering = reference(row.offering);
    const buyer = choice(row.buyer, ["external", "inter-max"] as const);
    const source = evidence(row.source);
    const tam = number(row.tam), sam = number(row.sam), som = number(row.som);
    const capacity = number(row.capacity);
    if (sam > tam || som > sam || som > capacity) throw new Error("Scenario exceeds market or capacity bounds");
    const price = number(row.priceMinor);
    const variable = number(row.variableCostMinor);
    const intermediate = number(row.intermediateCostMinor);
    if (intermediate > variable) throw new Error("Intermediate inputs exceed variable cost");
    const fixed = number(row.fixedOperatingCostMinor);
    const fixedIntermediate = number(row.fixedIntermediateCostMinor);
    if (fixedIntermediate > fixed) throw new Error("Fixed intermediate inputs exceed fixed operating cost");
    const capital = number(row.capitalMinor);
    const sales = moneyProduct(som, price);
    const variableCost = moneyProduct(som, variable);
    if (!Number.isSafeInteger(variableCost + fixed)) throw new Error("Scenario costs exceed safe integer range");
    return { allocation, offering, buyer, source, tam, sam, som, capacity, sales, variableCost, fixed, capital,
      contribution: sales - variableCost, operatingBalance: sales - variableCost - fixed,
      intermediateInputs: moneyProduct(som, intermediate) + fixedIntermediate,
      directValueAdded: sales - moneyProduct(som, intermediate) - fixedIntermediate };
  });
  const external = lines.filter(line => line.buyer === "external");
  const sum = (field: "sales" | "variableCost" | "fixed" | "capital" | "contribution" | "operatingBalance" | "directValueAdded") =>
    external.reduce((total, line) => {
      const next = total + line[field];
      if (!Number.isSafeInteger(next)) throw new Error("Portfolio projection exceeds safe integer range");
      return next;
    }, 0);
  return { id, horizon, currency, assumption, confidence, lines, projectedExternalSales: sum("sales"),
    projectedExternalContribution: sum("contribution"), projectedExternalOperatingBalance: sum("operatingBalance"),
    projectedVariableCosts: sum("variableCost"), projectedFixedOperatingCosts: sum("fixed"),
    projectedCapitalRequirements: sum("capital"), excludedInternalAllocations: lines.length - external.length,
    projectedDirectValueAdded: sum("directValueAdded"), indirectAndInduced: null, actualRevenue: null };
}
