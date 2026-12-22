import { releaseQualification } from "../../portal-os/revenue-activation.js";
import type { Gate, Registry, Row } from "./acquisition.js";

type Packet = Registry[number];
type Terms = { territory: string; usage: string; delivery: string; channel: string; from: number; until: number };
type Revision = { provenance?: string; revision?: string; revoked?: boolean; withdrawn?: boolean; superseded?: boolean };
export function currentRevision(record: Revision) {
  return ref(record.provenance) && ref(record.revision) && record.revoked === false &&
    record.withdrawn === false && record.superseded === false;
}
export type Projection = Revision & {
  scope: string; gate: Gate; source: string; custodian: string; destination: string;
  environment: string; project: string; offering: string; version: string; digest: string;
  observedAt: number; expiresAt: number; terms: Terms; synthetic: boolean;
  facts: Record<string, string>;
};

// Required fields of a custodian-certified excerpt, never the protected original.
const fields: Record<Gate, string[]> = {
  owner: ["title", "ownerId"], release: ["releaseId", "operationId", "qa"],
  rights: ["licence", "ownerId"], demand: ["buyerRequest", "segment", "units"],
  distribution: ["permission", "channel"], delivery: ["receipt", "entitlement", "releaseId"],
  quote: ["quote", "priceMinor", "currency"], marketplace: ["releaseId", "slug", "publication"],
  attribution: ["creator", "beneficiary", "releaseId"],
};

export function resolution(row: Row) {
  if (["rejected", "expired", "revoked"].includes(row.status))
    return [row.status, "Obtain a new scoped decision referencing the current revision."];
  if (row.status === "accepted") return ["verified", "Authority response only; check evidence and remaining requirements."];
  if (row.status === "synthetic") return ["rehearsal only", "Use a separate genuine invocation with accredited issuers."];
  if (row.status === "unverified") return ["awaiting issuer", "Revalidate issuer, mandate, signature and qualification."];
  if (row.blockers.length) return ["blocked", "Resolve " + row.blockers.join(", ") + " and bind a new response to current parent revisions."];
  if (row.issuerRole === "founder") return ["Founder decision required", row.purpose];
  if (row.issuers?.length) return ["ready for response", "Obtain a signed response from " + row.issuers.join(", ")];
  const stage = row.id.split(":")[1];
  const waiting = stage === "custody" ? "custodian" : stage === "access" ? "access authorization" :
    stage === "evidence" ? "evidence" : stage === "review" || stage === "delegate" ? "independent review" : "issuer";
  return ["awaiting " + waiting, "Register authorised " + row.issuerRole + " for " + row.id + ". " + row.purpose];
}

const ref = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9:._-]{0,159}$/.test(value);
export function conforms(p: Projection, target: Packet, gate: Gate, terms: Terms, now: number) {
  const f = p?.facts;
  if (!f || typeof f !== "object" || !p.terms || p.scope !== target.scope || p.gate !== gate ||
    p.environment !== target.environment || p.project !== target.origin || p.offering !== target.offering ||
    p.version !== target.version || p.digest !== target.digest || !ref(p.source) ||
    !Number.isSafeInteger(p.observedAt) || p.observedAt <= 0 || p.observedAt > now ||
    !Number.isSafeInteger(p.expiresAt) || p.expiresAt <= now || terms.from > now || terms.until <= now ||
    !Object.entries(terms).every(([k,v]) => p.terms[k as keyof Terms] === v) ||
    !fields[gate].every(k => ref(f[k]))) return false;
  switch (gate) {
    case "demand": return /^[1-9]\d*$/.test(f.units) && Number.isSafeInteger(Number(f.units));
    case "quote": return /^[1-9]\d*$/.test(f.priceMinor) && Number.isSafeInteger(Number(f.priceMinor)) && /^[A-Z]{3}$/.test(f.currency);
    case "distribution": return f.channel === terms.channel;
    case "marketplace": return f.publication === "published" && /^[a-z0-9-]+$/.test(f.slug);
    default: return true;
  }
}

export type ReadProjection = (scope: string, gate: Gate, digest: string) => Promise<Projection | null>;
export type FactoryRecord = Revision & {
  registered: boolean; effectiveAt: number; releaseAuthority: string; releaseAuthorized: boolean;
  distributionAuthorized: boolean; environment: string;
  scope: string; offering: string; project: string; digest: string; version: string; operationId: string;
  releaseId: string; ownerId: string; creator: string; slug: string; priceMinor: number; currency: string;
  synthetic: boolean; published: boolean; observedAt: number; expiresAt: number;
};
export type FactoryReader = (scope: string) => Promise<FactoryRecord | null>;
export function matchesRegistration(record: FactoryRecord, packet: Packet, now: number) {
  return currentRevision(record) && record.synthetic === false && record.registered === true &&
    record.scope === packet.scope && record.environment === packet.environment &&
    record.version === packet.version && record.offering === packet.offering &&
    record.project === packet.origin && record.digest === packet.digest &&
    record.releaseAuthority === "MAX-Founder" && Number.isSafeInteger(record.effectiveAt) &&
    record.effectiveAt > 0 && record.effectiveAt <= record.observedAt &&
    Number.isSafeInteger(record.expiresAt) && record.expiresAt > now &&
    Number.isSafeInteger(record.observedAt) && record.observedAt <= now &&
    now - record.observedAt <= 30 * 86400000;
}
export async function verifyGates(packet: Packet, terms: Terms | undefined, read: ReadProjection | undefined, now: number, factory?: FactoryReader) {
  const current = (id: string) => {
    const row = packet.rows.find(r => r.id === id);
    return row?.status === "accepted" ? packet.history.find(e => e.id === row.previous)?.decision : undefined;
  };
  // Reassessment must not retain a previous verdict after expiry or withdrawal.
  for (const gate of packet.gates) {
    gate.verification = "unverified";
    delete gate.evidence;
  }
  const records = new Map<Gate, Projection>();
  const candidate = current("origin");
  const expected = candidate && current("factory") ? await factory?.(packet.scope).catch(() => null) : null;
  packet.factoryMatched = !!expected && matchesRegistration(expected, packet, now);
  const gates: Record<string, unknown> = {};
  for (const g of packet.gates) {
    const gate = g.gate;
    const evidence = current(gate + ":evidence"), review = current(gate + ":review");
    const access = current(gate + ":access");
    if (!access || !evidence || !candidate || !current("factory") || !current(gate + ":custody")) {
      g.reason = "Requires current origin, Factory, custody, access and evidence records.";
      continue;
    }
    if (!review || review.from < evidence.from || !ref(review.provenance) || !ref(packet.origin) ||
        !ref(packet.version) || review.issuer === candidate.issuer || review.issuer === current("factory")?.issuer ||
        review.issuer === current(gate + ":custody")?.issuer) {
      g.reason = "Requires a current, independently delegated review of the acquired excerpt.";
      continue;
    }
    const custodians = packet.sources?.filter(s => s.boundary === "MII_EVIDENCE");
    const endpoint = custodians?.length === 1 ? custodians[0] : custodians?.find(s => s.permissions?.includes(gate));
    if (packet.sources && (!endpoint?.connected || endpoint.custodian !== evidence.issuer)) {
      g.reason = "Requires a connected source for the authorised evidence custodian.";
      continue;
    }
    if (packet.academy) {
      // Receipt provenance only: no protected read or terms inferred from the draft.
      g.reason = "Scoped decisions received. Bind the final approved version and commercial terms in private intake; reverify with fresh mandates.";
      continue;
    }
    if (!read || !terms) {
      g.reason = "Requires approved commercial terms, final artifact and evidence adapter.";
      continue;
    }
    g.reason = "Evidence unavailable, expired, inconsistent or outside the authorised scope.";
    try {
      const p = await read(packet.scope, gate, evidence.digest);
      if (!p || !currentRevision(p) || p.synthetic !== false || !conforms(p, packet, gate, terms, now) ||
          p.custodian !== evidence.issuer || p.source !== evidence.source || p.destination !== access.destination ||
          p.observedAt > evidence.from) continue;
      g.evidence = evidence.digest;
      records.set(gate, p);
      g.reason = "Verified excerpt requires matching release and current publication controls.";
      gates[gate] = { status: "VERIFIED", evidence: { ref: p.source, observedAt: p.observedAt },
        review: { ref: review.provenance, observedAt: review.from } };
    } catch { /* A missing projection must not stop the other gates. */ }
  }
  const facts = (gate: Gate) => records.get(gate)?.facts;
  const owner = facts("owner"), release = facts("release"), quote = facts("quote"),
    listing = facts("marketplace"), attribution = facts("attribution");
  if (!owner || !release || !quote || !listing || !attribution || !current("release") ||
      !current("distribution") || !current("publication") || owner.ownerId !== facts("rights")?.ownerId ||
      !facts("distribution") || listing.releaseId !== release.releaseId || attribution.releaseId !== release.releaseId) return;
  if (facts("delivery")?.releaseId !== release.releaseId) delete gates.delivery;
  const identity = { project: packet.origin, digest: packet.digest, version: packet.version,
    ownerId: owner.ownerId, operationId: release.operationId, releaseId: release.releaseId, creator: attribution.creator };
  const mapping = { slug: listing.slug, priceMinor: Number(quote.priceMinor), currency: quote.currency };
  if (!expected || !packet.factoryMatched || expected.published !== true ||
      expected.releaseAuthorized !== true || expected.distributionAuthorized !== true) return;
  const assessment = releaseQualification({ ...identity, listing: mapping, gates }, now, "evidence-intake",
    { ...expected, marketplace: true });
  if (!assessment.matchesListing || assessment.requirements.some(r =>
    ["owner", "release", "rights", "distribution", "quote", "marketplace", "attribution"].includes(r.gate) &&
    r.disposition !== "VERIFIED")) return;
  for (const g of packet.gates) {
    if (assessment.requirements.some(r => r.gate === g.gate && r.disposition === "VERIFIED")) {
      g.verification = "verified";
      g.reason = "Authenticated, independently reviewed evidence matched the release and listing.";
    }
  }
}
