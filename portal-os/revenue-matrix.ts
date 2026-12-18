import {
  matrixVersion,
  type Capability,
  type Channel,
  type Demand,
  type Evidence,
  type Matrix,
} from "../contracts/revenue/rehearsal";

const maxAgeMs = 30 * 24 * 60 * 60 * 1000;
type Row = Record<string, unknown>;

function requireMatrix(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function row(value: unknown): Row {
  requireMatrix(value && typeof value === "object" && !Array.isArray(value), "Expected an object");
  return value as Row;
}
function ref(value: unknown): string {
  requireMatrix(typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9:._-]{0,159}$/.test(value), "Invalid matrix reference");
  return value;
}
function integer(value: unknown, minimum = 0): number {
  requireMatrix(typeof value === "number" && Number.isSafeInteger(value) && value >= minimum, "Invalid matrix number");
  return value;
}
function evidence(value: unknown): Evidence {
  const e = row(value);
  return { ref: ref(e.ref), observedAt: integer(e.observedAt, 1) };
}
function rows<T extends { id: string }>(value: unknown, parse: (row: Row) => T): T[] {
  requireMatrix(Array.isArray(value) && value.length <= 250, "Expected at most 250 rows per matrix input");
  const result = value.map(entry => parse(row(entry)));
  requireMatrix(new Set(result.map(r => r.id)).size === result.length, "Duplicate matrix ID");
  return result;
}

export function parseMatrix(input: unknown): Matrix {
  const value = row(input);
  requireMatrix(value.version === matrixVersion, "Unsupported matrix version");
  const demand = rows(value.demand, (r): Demand => ({
    id: ref(r.id), category: ref(r.category), market: ref(r.market), segment: ref(r.segment),
    requestedUnits: integer(r.requestedUnits, 1), evidence: evidence(r.evidence),
  }));
  const capabilities = rows(value.capabilities, (r): Capability => {
    const release = row(r.release);
    const quote = row(r.quote);
    const currency = ref(quote.currency);
    const digest = ref(release.digest);
    requireMatrix(/^[A-Z]{3}$/.test(currency) && /^[a-f0-9]{64}$/.test(digest), "Invalid currency or release digest");
    return {
      id: ref(r.id), category: ref(r.category), market: ref(r.market),
      availableUnits: integer(r.availableUnits),
      release: { operationId: ref(release.operationId), digest, version: ref(release.version), terms: ref(release.terms) },
      quote: { priceMinor: integer(quote.priceMinor), currency, expiresAt: integer(quote.expiresAt, 1) },
      evidence: evidence(r.evidence), rights: evidence(r.rights), qa: evidence(r.qa),
    };
  });
  const capabilityById = new Map(capabilities.map(entry => [entry.id, entry]));
  const channels = rows(value.channels, (r): Channel => {
    const capabilityId = ref(r.capabilityId);
    const market = ref(r.market);
    requireMatrix(r.kind === "marketplace" || r.kind === "partner", "Invalid distribution channel");
    requireMatrix(capabilityById.get(capabilityId)?.market === market, "Channel capability must exist in its market");
    return { id: ref(r.id), capabilityId, market, kind: r.kind, review: evidence(r.review) };
  });
  return { version: matrixVersion, demand, capabilities, channels };
}

/** Qualify each potential match independently. No reservations or revenue estimates. */
export function assessMatrix(input: unknown, asOf: number) {
  const matrix = parseMatrix(input);
  integer(asOf, 1);
  const current = (e: Evidence) => e.observedAt <= asOf && asOf - e.observedAt <= maxAgeMs;
  return matrix.demand.map(demand => {
    const candidates = matrix.capabilities.filter(c => c.category === demand.category && c.market === demand.market);
    const matches = candidates.map(capability => {
      const blockers: string[] = [];
      if (!current(demand.evidence)) blockers.push("Refresh demand evidence");
      if (!current(capability.evidence)) blockers.push("Refresh capability evidence");
      if (!current(capability.rights)) blockers.push("Refresh rights evidence");
      if (!current(capability.qa)) blockers.push("Refresh QA evidence");
      if (capability.availableUnits < demand.requestedUnits) blockers.push("Insufficient capacity");
      if (capability.quote.expiresAt <= asOf) blockers.push("Quote expired");
      const channels = matrix.channels.filter(c => c.capabilityId === capability.id);
      const routes = channels.map(channel => ({
        ...channel,
        blockers: current(channel.review) ? [] : ["Refresh channel review"],
      }));
      if (!routes.some(r => !r.blockers.length)) blockers.push("No current channel review");
      return { capability, blockers, routes };
    });
    const eligible = matches.filter(match => !match.blockers.length);
    return {
      demand,
      matches,
      status: eligible.length ? "ready-for-review" as const : "held" as const,
      blockers: candidates.length ? [] : ["No capability for this category and market"],
    };
  });
}
