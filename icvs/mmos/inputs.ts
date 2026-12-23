import type { Gate, Registry, Row } from "./acquisition.js";
import { qualificationGates } from "../../portal-os/revenue-activation.js";
import { bindingStages, boundaries, type SourceReceipt } from "./sources.js";

export type Submission = {
  digest: string; request: string; at: number;
  state: "received" | "quarantined" | "under-review" | "rejected" | "verified" | "synthetic";
  reason: string;
};
type Packet = Registry[number];
const operations: Record<string, Gate[]> = {
  infrastructure: ["marketplace", "delivery"], isolation: ["marketplace", "delivery"],
  agreements: ["delivery", "quote"], support: ["delivery"], inventory: ["delivery"],
  booking: ["delivery"], settlement: ["attribution", "delivery"], fulfillment: ["delivery"],
  production: ["marketplace", "delivery"], release: ["release"], distribution: ["distribution"],
  publication: ["marketplace"],
};

function category(row: Row) {
  if (row.issuerRole === "founder") return "Founder decision";
  if (operations[row.id]) return "production or provider";
  if (row.id.endsWith(":review") || row.id.endsWith(":delegate")) return "independent review";
  if (row.id.endsWith(":evidence")) return "evidence";
  if (row.id.endsWith(":custody")) return "external input";
  return "authorization";
}

const controls = {
  submission: "Governor resume with write consent, signed reference envelope and exact previous and ordered parent hashes. No protected payload.",
  verification: "Current directory mandate per issuer, role, scope and request. Ed25519 over max-mii-authority:v1: + sorted decision JSON; check artifact, provenance, authorisation chain and independent qualifications.",
  validity: "UTC epoch milliseconds: from inclusive, until exclusive within mandate. Revalidate suspension, supersession, expiry and revocation on every inspection and resume.",
  connection: "Separate verifier and approver signatures, private service binding, fresh signed scope challenge; no operator-supplied address or key.",
  fields: ["scope", "request", "issuer", "subject", "action", "source", "digest", "provenance", "reason", "destination", "from", "until", "previous", "parents", "synthetic"],
};

// Derived from the same authenticated rows as the journal. These are input contracts,
// never new requests, review grants or alternate execution state.
function live(source: SourceReceipt, permission: string) {
  return source.mode === "live" && source.status === "CONNECTED" && source.connected &&
    source.authorized && source.verified && source.permissions?.includes(permission) === true;
}

export function inputPlan(packet: Packet) {
  const { scope, origin, offering, version, digest, environment, source } = packet;
  const candidate = { scope, origin, offering, version, digest, environment, source };
  const all = new Map(packet.rows.map(row => [row.id, row]));
  const chains = new Map<string, Set<string>>();
  const inputs = packet.rows.map(row => {
    const ancestors = new Set<string>();
    for (const id of row.needs) {
      const parents = chains.get(id);
      if (!parents) throw Error("Input missing or out of dependency order");
      parents.forEach(parent => ancestors.add(parent));
      ancestors.add(id);
    }
    chains.set(row.id, ancestors);
    const missing = [...ancestors].filter(id => all.get(id)?.status !== "accepted");
    const gates = row.gate ? [row.gate] : operations[row.id] ?? [...qualificationGates];
    const audience = row.issuers ?? [];
    const directory = packet.sources?.find(s => s.boundary === "MII_ISSUER_DIRECTORY");
    const independent = !missing.length;
    const permission = row.boundary === "MII_EVIDENCE" ? row.gate :
      row.boundary === "MII_FACTORY_RECORDS" ? "factory" : row.id;
    const route = packet.sources?.filter(s => s.scope === scope && s.boundary === row.boundary && live(s, permission ?? ""));
    const permitted = directory?.scope === scope && live(directory, row.id) && route?.length === 1 &&
      (row.boundary !== "MII_EVIDENCE" || audience.includes(route[0].custodian ?? ""));
    return {
      id: row.id, scope, category: category(row), role: row.issuerRole, eligibleIssuers: audience,
      record: row.purpose, requirement: row.requirement, gates, method: row.method,
      directoryPermission: row.id, source: row.boundary, permission, needs: row.needs, missing,
      unlocks: packet.rows.filter(other => other.needs.includes(row.id)).map(other => other.id),
      independent, readyForDecision: independent && permitted && !!audience.length && row.status === "pending",
      state: row.acquisitionState, next: missing.length ? "Resolve " + missing.join(", ") + " before " + row.id :
        row.status === "synthetic" ? "Rehearsal only. Use a new genuine invocation." : row.next,
      previous: row.previous, parents: row.parents,
    };
  });
  // Decision DAG and commercial acceptance are different. For example a review
  // must precede the excerpt read, not wait for the excerpt it authorises.
  const acceptance = {
    supply: { gates: [], records: ["origin", "factory"], check: "Independent registration comparison" },
    rights: { gates: ["owner", "rights", "attribution"], records: [], check: "Title, licence and lineage" },
    qualification: { gates: [...qualificationGates], records: ["release", "publication", "distribution"], check: "Current WP003 assessment" },
    release: { gates: ["release"], records: ["release"], check: "Founder decision for the exact artifact" },
    distribution: { gates: ["distribution", "marketplace"], records: ["distribution", "publication"], check: "Current channel and published listing" },
    production: { gates: [], records: ["infrastructure", "isolation", "agreements", "production"], check: "Independent hosted isolation and binding verification" },
    delivery: { gates: ["delivery"], records: ["agreements", "fulfillment", "settlement"], check: "Real entitlement, fulfilment and recovery evidence" },
    services: { gates: [], records: ["support", "inventory", "booking", "settlement"], check: "Independent service capacity and settlement verification" },
  };
  const requirements = Object.entries(acceptance).map(([id, criterion]) => {
    const gateIds: string[] = criterion.gates;
    const records: string[] = criterion.records;
    const relevant = inputs.filter(i => records.includes(i.id) || gateIds.includes(all.get(i.id)?.gate ?? ""));
    const outstanding = relevant.filter(i => i.state !== "VERIFIED");
    const unverified = packet.gates.filter(g => gateIds.includes(g.gate) && g.verification !== "verified");
    const requiresAdapter = id === "services" || (id === "production" && !packet.readiness?.some(r => r.productionReady));
    return { id, check: criterion.check, obligations: relevant.map(i => i.id),
      outstanding: outstanding.map(i => i.id), unverified: unverified.map(g => g.gate),
      implementation: id === "production" && packet.readiness && requiresAdapter ? packet.readiness.find(r => r.environment === "production")?.next : requiresAdapter ? "Missing internal implementation: no approved runtime verifier for " + criterion.check : undefined,
      readyForAssessment: !requiresAdapter && !outstanding.length && !unverified.length && packet.factoryMatched === true,
      next: outstanding.find(i => i.independent)?.next ?? outstanding[0]?.next ?? unverified[0]?.reason ?? criterion.check };
  });
  const gates = packet.gates.map(g => {
    const chain = inputs.filter(i => i.gates.includes(g.gate));
    const outstanding = chain.filter(i => i.state !== "VERIFIED");
    const evidence = all.get(g.gate + ":evidence")!;
    const decision = packet.history.find(h => h.id === evidence.previous)?.decision;
    const sources = packet.sources?.filter(s => s.scope === scope && s.boundary === "MII_EVIDENCE" && live(s, g.gate)) ?? [];
    const source = sources.length === 1 ? sources[0] : undefined;
    const state = decision?.synthetic ? "SYNTHETIC" :
      ["REJECTED", "REVOKED", "EXPIRED"].includes(evidence.acquisitionState ?? "") ? evidence.acquisitionState :
      evidence.status !== "accepted" ? decision ? "UNVERIFIED" : "MISSING" :
      !source || source.custodian !== decision?.issuer ? "SOURCE_REQUIRED" :
      g.evidence ? "EXCERPT_VALIDATED" : "REFERENCE_ONLY";
    const intake = { scope, state, connected: !!source, registration: source?.registration,
      custodian: source?.custodian, decision: decision ? evidence.previous : undefined,
      reference: decision && !decision.synthetic && evidence.status === "accepted" ?
        { original: decision.source, issuer: decision.issuer, digest: decision.digest,
          provenance: decision.provenance, expires: decision.until } : undefined };
    return { ...g, intake, prerequisites: ["origin", "factory", ...inputs.filter(i => all.get(i.id)?.gate === g.gate).map(i => i.id)],
      obligations: chain.map(i => i.id), outstanding: outstanding.map(i => i.id),
      founder: ["release", "distribution", "publication"],
      sources: [...boundaries], next: outstanding.find(i => i.independent)?.next ?? g.reason };
  });
  const spaces = new Set(["MAX-ACADEMY", "MAX-GAMES", "MAX-MEDIA", "MAX-SPORTS", origin.toUpperCase()]);
  const manifests = [...spaces, "MAX-FACTORY", "MAX-MARKETPLACE"].map(space => {
    const factory = space === "MAX-FACTORY", market = space === "MAX-MARKETPLACE";
    const assigned = space === origin.toUpperCase() || factory || market;
    return { space, candidate: assigned ? candidate : null,
      connection: factory ? ["MII_ISSUER_DIRECTORY", "MII_FACTORY_RECORDS"] : [...boundaries],
      authority: factory ? "Factory registration authority" : market ? "Governed commercial and operational authorities" :
        "Authorised " + space + " output issuer",
      boundary: factory ? "Independent registration, version, revocation, Founder release and publication comparison" :
        market ? "Private qualification, distribution and operations; no customer access" :
        "Separate originating authority, approved output, version, provenance, rights and sharing scope",
      required: factory ? ["origin", "factory", "release", "distribution", "publication"] :
        market ? inputs.map(i => i.id) : inputs.filter(i => i.id === "origin" || i.id === "factory" || all.get(i.id)?.gate).map(i => i.id),
      next: !assigned ? "Supply a separately reviewed origin output with its own environment, producer, version, digest and provenance. Obtain a new scope before accepting decisions." :
        factory ? "Compare independent records only after origin and Factory decisions." :
        "Resolve the applicable scoped inputs; technical success confers no rights." };
  });
  const bindings = boundaries.map(boundary => ({ boundary, stages: bindingStages, scope,
    minimumPermissions: ["discover", boundary === "MII_ISSUER_DIRECTORY" ? "issuers" :
      boundary === "MII_FACTORY_RECORDS" ? "factory" : "<approved gate>"],
    ready: packet.sources?.some(s => s.scope === scope && s.boundary === boundary && live(s, "discover") &&
      (boundary !== "MII_EVIDENCE" || qualificationGates.some(g => live(s, g)))) ?? false,
    required: ["source", "owner", "custodian", "registration", "verification", "approval", "verifier", "approver",
      "publicKey", "from", "until", "revoked", "suspended", "synthetic", "method", "verified", "approved"],
    permissions: ["discover", ...(boundary === "MII_ISSUER_DIRECTORY" ? ["issuers", ...inputs.map(i => i.id)] :
      boundary === "MII_EVIDENCE" ? [...qualificationGates, ...(packet.readiness ? ["runtime:staging", "runtime:production"] : [])] : ["factory"])],
    next: packet.sources?.filter(s => s.boundary === boundary).map(s => s.next) }));
  return { schema: "mii.inputs.v1", candidate, controls, bindings, inputs, gates, manifests, requirements };
}
export type InputPlan = ReturnType<typeof inputPlan>;

// Read-only critical path over the existing decision DAG. A signed decision
// alone is never a WP003 verdict or proof of a sale.
export function revenuePath(plan: InputPlan, localProofs: readonly string[] = []) {
  const gates = plan.gates.map(g => {
    const dependencies = plan.inputs.filter(i => g.prerequisites.includes(i.id));
    const status = dependencies.some(i => i.state === "REJECTED") ? "REJECTED" :
      g.review === "synthetic" || g.intake.state === "SYNTHETIC" ? "SYNTHETIC" :
      g.verification === "verified" && g.intake.state === "EXCERPT_VALIDATED" &&
        g.intake.scope === plan.candidate.scope && g.intake.reference &&
        g.prerequisites.length > 0 && g.prerequisites.every(id =>
          dependencies.some(i => i.id === id && i.scope === plan.candidate.scope && i.state === "VERIFIED")) ? "VERIFIED" :
      dependencies.some(i => i.readyForDecision) ? "PENDING" : "BLOCKED";
    return { gate: g.gate, status, reason: g.reason, next: g.next, prerequisites: g.prerequisites };
  });
  const stages = [
    { id: "supply", action: "Match approved Academy version and digest to independent Factory registration." },
    { id: "rights", action: "Review title, licence and beneficiary lineage. Confirm demand and authorised quote in parallel." },
    { id: "production", action: "Verify dedicated storage, migration, authentication and provider agreements before activation." },
    { id: "release", action: "Require separate Founder decision on final artifact and terms." },
    { id: "distribution", action: "Require distribution and publication approvals and a current matching listing." },
    { id: "qualification", action: "Require all nine WP003 verdicts including genuine authorised delivery evidence." },
    { id: "delivery", action: "Match customer order, provider capture, entitlement, successful delivery and attributed net settlement after refunds." },
  ].map(stage => {
    const requirement = plan.requirements.find(r => r.id === stage.id)!;
    return { ...stage, outstanding: requirement.outstanding, unverified: requirement.unverified,
      next: requirement.next, eligibleForAssessment: requirement.readyForAssessment };
  });
  // Project existing verdicts and mandates. Neither a workflow decision nor a
  // provider rehearsal can supply a live order, receipt or financial statement.
  const independentlyVerified = gates.filter(g => g.status === "VERIFIED").length;
  const missingGates = qualificationGates.filter(id =>
    !gates.some(g => g.gate === id && g.status === "VERIFIED"));
  const missingProofs = ["storage", "customer", "commerce", "isolation", "hosting-boundary", "delivery-drill"]
    .filter(id => !localProofs.includes(id));
  const unresolved = (ids: string[]) => ids.filter(id => !plan.inputs.some(i =>
    i.id === id && i.scope === plan.candidate.scope && i.state === "VERIFIED" && !i.missing.length));
  const mandates = unresolved(["origin", "factory", "release", "distribution", "publication", "production"]);
  const runtime = plan.requirements.find(r => r.id === "production");
  const operations = unresolved(["infrastructure", "isolation", "agreements", "support", "settlement", "fulfillment"]);
  if (!runtime?.readyForAssessment) operations.push("independent production runtime verification");
  const lifecycle = [
    { id: "technical", status: missingProofs.length ? "INCOMPLETE" : "LOCAL_PROOFS_ONLY", missing: missingProofs },
    { id: "operations", status: operations.length ? "BLOCKED" : "READY_FOR_ASSESSMENT", missing: operations },
    { id: "qualification", status: missingGates.length ? "HELD" : "GATES_VERIFIED", missing: missingGates },
    { id: "authority", status: mandates.length ? "BLOCKED" : "DECISIONS_RECORDED", missing: mandates },
    { id: "payment", status: "NOT_VERIFIED", missing: ["Genuine buyer order at approved terms", "Authenticated live capture matching order, amount and currency"] },
    { id: "fulfillment", status: "NOT_VERIFIED", missing: ["Order-bound entitlement", "Independent delivery receipt for the purchased artifact digest"] },
    { id: "revenue", status: "NOT_VERIFIED", missing: ["Same-order settlement net of refunds and disputes", "Financial receipt and beneficiary reconciliation"] },
  ];
  return { gates, stages, lifecycle, independentlyVerified,
    readyInputs: plan.inputs.filter(i => i.readyForDecision && !["inventory", "booking"].includes(i.id)).map(i => i.id),
    revenue: "NOT_VERIFIED", artifact: "Private draft only; final version and approved terms required." };
}
export type RevenuePath = ReturnType<typeof revenuePath>;
