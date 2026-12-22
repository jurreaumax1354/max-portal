import type { Readiness } from "./runtime.js";
import type { InputPlan, Submission } from "./inputs.js";
import type { AcquisitionState, Boundary, SourceHistory, SourceReceipt } from "./sources.js";
import { qualificationGates } from "../../portal-os/revenue-activation.js";
import { academyEvidenceRequests, academyQualification } from "../mii-readiness.js";
import { dependencyOrder, type SnapshotRunView } from "../mii-snapshots.js";
import { reviewers } from "./supply.js";

export type Gate = typeof qualificationGates[number];
type Request = { id: string; requirement: string; issuerRole: string; purpose: string; needs: string[]; gate?: Gate };
const definitions: Record<Gate, string> = {
  owner: "Legal title and accountable authority for the artifact",
  rights: "Licence, assets, permitted uses, territories, channels, duration and revocations",
  demand: "Dated buyer request, segment and units",
  release: "Founder decision, release manifest, version and QA sign-off",
  distribution: "Channel, audience, territorial permissions and restrictions",
  delivery: "Entitlement, fulfilment and recovery receipts",
  quote: "Approved terms, currency, price, validity and cost basis",
  marketplace: "Current authorised listing revision and published release mapping",
  attribution: "Creator, beneficiary and contribution lineage",
};

export function requests(academy: boolean) {
  const rows: Request[] = [];
  function add(id: string, requirement: string, issuerRole: string, purpose: string, needs: string[] = [], gate?: Gate) {
    rows.push({ id, requirement, issuerRole, purpose, needs, ...(gate && { gate }) });
  }
  add("origin", "supply", "origin", "Approve the exact version, source, digest, commercial intake and sharing limits");
  add("factory", "supply", "factory", "Authorise Factory intake for this output, not publication", ["origin"]);
  for (const gate of qualificationGates) {
    const original = academy && academyEvidenceRequests.find(row => row.gate.toLowerCase() === (gate === "owner" ? "ownership" : gate));
    const requirement = gate === "owner" || gate === "rights" ? "rights" : "qualification";
    const name = (step: string) => gate + ":" + step;
    add(name("custody"), requirement, "records", "Identify custodian and original: " + definitions[gate], [], gate);
    add(name("delegate"), requirement, "delegator", "Appoint independent " + reviewers[gate] + " for " + gate, [name("custody")], gate);
    add(name("access"), requirement, "custodian", original ? original.reviewScope.minimumDisclosure :
      "Read-only minimised excerpt: " + definitions[gate], [name("custody"), name("delegate")], gate);
    add(name("evidence"), requirement, "custodian", "Attest original reference and SHA-256; no payload",
      [name("custody"), name("access")], gate);
    add(name("review"), requirement, "reviewer", original ? original.reviewScope.verify : "Independently verify " + definitions[gate],
      [name("delegate"), name("evidence")], gate);
  }
  add("release", "release", "founder", "Explicit artifact-specific release decision", ["factory", "owner:review", "rights:review", "quote:review"]);
  add("distribution", "distribution", "founder", "Approve exact distribution restrictions", ["release", "distribution:review"]);
  add("publication", "distribution", "founder", "Separate publication decision", ["distribution"]);
  add("infrastructure", "production", "infrastructure", "Approved assets, environment, migration and rollback plan");
  add("isolation", "production", "security", "Independent D1, staging bindings and access isolation verification", ["infrastructure"]);
  add("agreements", "production", "provider", "Current identity, payments and delivery agreements and authorised interfaces");
  add("support", "services", "operations", "Accountable operator, customer support, escalation and recovery commitments");
  add("inventory", "services", "operations", "Service inventory, capacity controls and availability contract");
  add("booking", "services", "operations", "Reservation, scheduling, cancellation and retry contract", ["inventory"]);
  add("settlement", "services", "finance", "Beneficiary, settlement agreement and reconciliation controls", ["agreements"]);
  add("fulfillment", "delivery", "operations", "Entitlement, fulfilment, revocation and recovery controls", ["support", "agreements"]);
  add("production", "production", "founder", "Separate production decision; no deployment", ["isolation", "agreements", "support"]);
  return rows;
}

export function candidates(view: SnapshotRunView) {
  const rows = view.graph.flatMap(({ requirement, result }) => {
    const intake = result?.intake;
    if (requirement.operation.kind !== "commercial-intake" || !intake) return [];
    return [{ node: requirement.id, origin: intake.origin.project, environment: intake.origin.environment,
      offering: intake.offering, version: intake.supply.version, digest: intake.supply.digest,
      source: intake.supply.output, producer: intake.producer, academy: false }];
  });
  if (view.graph.some(n => n.requirement.operation.kind === "marketplace-environment" &&
    n.requirement.id === "acquisition" && n.result?.state === "passed")) {
    rows.push({ node: "acquisition", origin: ["wp005-v1", "wp006-v1", "wp007-v1", "wp008-v1", "wp009-v1", "wp010-v1", "wp011-v1", "wp011-r2", "wp012-v1", "wp013-v1","wp014-v1","wp015-v1","wp016-v1"].includes(view.target.version) ? "MAX-ACADEMY" : "MAX-CHESS", environment: view.target.scope.environment,
      offering: academyQualification.candidateId, version: "private-draft", digest: academyQualification.provenance.draftSha256,
      source: academyQualification.provenance.lessonCommit, producer: academyQualification.designation.accountableOwner, academy: true });
  }
  return rows;
}

export type Candidate = ReturnType<typeof candidates>[number];
export type Decision = {
  scope: string; request: string; issuer: string; subject: string; action: "accept" | "reject" | "revoke";
  source: string; digest: string; provenance: string; reason: string; destination: string;
  from: number; until: number; previous: string; parents: string[]; synthetic: boolean;
};
export type Signed = { decision: Decision; signature: string };
export type Entry = Signed & { id: string; recorded: number };
export type Row = Request & {
  boundary?: Boundary; method?: string; responsible?: string; received?: boolean; acquisitionState?: AcquisitionState;
  resolution?: string; next?: string; issuers?: string[];
 previous: string; parents: string[]; blockers: string[]; status:
  "pending" | "blocked" | "accepted" | "rejected" | "expired" | "revoked" | "unverified" | "synthetic" };
export type Issuer = Pick<Pin, "issuer" | "role" | "request" | "from" | "until" | "revoked" | "synthetic"> & {
  fingerprint: string; registration: string; status: string;
};
export type Registry = (Candidate & {
  firstRevenue?: import("./inputs.js").RevenuePath;
  readiness?: Readiness[];
  inputs?: InputPlan; submissions?: Submission[];
  sources?: SourceReceipt[]; sourceHistory?: SourceHistory[]; factoryMatched?: boolean;
  issuers: Issuer[];
  authorizations: { request: string; issuer: string; decision: string; until: number }[];
 scope: string; rows: Row[]; history: Entry[];
  gates: { gate: Gate; required: string; reviewerRole: string; verification: "unverified" | "verified"; reason?: string; evidence?: string; review: Row["status"] }[] })[];
export function gateProgress(rows: Row[]): Registry[number]["gates"] {
  return qualificationGates.map(gate => ({ gate, required: definitions[gate], reviewerRole: reviewers[gate],
    verification: "unverified" as const, review: rows.find(r => r.id === gate + ":review")!.status }));
}
export type Pin = {
  scope: string; request: string; issuer: string; role: string; publicKey: string;
  from: number; until: number; synthetic: boolean; revoked: boolean;
  registration?: string; environment?: string; origin?: string; offering?: string; version?: string; artifact?: string;
  qualification?: { reviewer: string; ref: string; role: string; expiresAt: number; independent: boolean };
};

// Both a new decision and a read of an old one use the current trust policy.
export function eligible(row: Request, entry: Entry, pin: Pin, parents: Decision[], candidate: Candidate,
  owner: string, now: number) {
  const d = entry.decision;
  if (pin.issuer !== d.issuer || pin.role !== row.issuerRole || pin.request !== row.id ||
      pin.scope !== d.scope || pin.synthetic !== d.synthetic || pin.revoked !== false ||
      !Number.isSafeInteger(pin.from) || !Number.isSafeInteger(pin.until) ||
      pin.from > d.from || pin.until < d.until || pin.until <= now ||
      entry.recorded < d.from || entry.recorded >= d.until) return false;
  if (row.issuerRole === "founder" && (d.synthetic || d.issuer !== "MAX-Founder")) return false;
  if (d.action === "revoke" || (d.action === "reject" && row.issuerRole !== "reviewer" && row.issuerRole !== "custodian")) return true;
  if (parents.some(p => p.synthetic !== d.synthetic || p.from > d.from)) return false;
  const [first, second] = parents;
  if (row.id.endsWith(":delegate")) {
    if (!row.gate || !pin.qualification || pin.qualification.role !== reviewers[row.gate] ||
      pin.qualification.independent !== true || !pin.qualification.ref ||
      !Number.isSafeInteger(pin.qualification.expiresAt) || pin.qualification.expiresAt <= now ||
      pin.qualification.reviewer !== d.subject) return false;
    return !!first && ![owner, candidate.producer, first.subject, first.issuer, d.issuer, "MAX-Founder"].includes(d.subject);
  }
  if (row.issuerRole === "custodian") {
    return !!first && !!second && d.issuer === first.subject && d.source === first.source &&
      d.digest === first.digest && d.subject === second.subject &&
      (!row.id.endsWith(":evidence") || d.destination === second.destination);
  }
  if (row.issuerRole === "reviewer") {
    const q = pin.qualification;
    return !!first && !!second && !!row.gate && !!q && q.independent === true &&
      q.reviewer === d.issuer && !!q.ref && q.role === reviewers[row.gate] && Number.isSafeInteger(q.expiresAt) && now < q.expiresAt &&
      first.subject === d.issuer && d.issuer === d.subject && d.issuer !== second.issuer &&
      d.provenance !== second.provenance && d.provenance !== second.source &&
      d.digest === second.digest && d.source === second.source && d.destination === second.destination;
  }
  return true;
}

// A projection over the MII journal, not a task executor. A replacement
// invalidates all dependent decisions even if the same issuer signs again.
export async function projectRequests(candidate: Candidate, history: Entry[], now: number,
  authenticate: (request: Request, entry: Entry, parents: Decision[]) => Promise<boolean>): Promise<Row[]> {
  const latest = new Map(history.map(item => [item.decision.request, item]));
  const rows = new Map<string, Row>();
  const graph = requests(candidate.academy).map(request => ({ id: request.id, dependsOn: request.needs, request }));
  for (const { request } of dependencyOrder(graph)) {
    const item = latest.get(request.id);
    const d = item?.decision;
    const dependencies = request.needs.map(id => rows.get(id)!);
    const blockers = dependencies.filter(p => !["accepted", "synthetic"].includes(p.status)).map(p => p.id);
    const parents = dependencies.map(p => p.previous);
    const row: Row = { ...request, previous: item?.id ?? "none", blockers, parents, status: blockers.length ? "blocked" : "pending" };
    if (item && d) {
      if (d.action === "revoke") row.status = "revoked";
      else if (now >= d.until) row.status = "expired";
      else if (d.action === "reject") row.status = "rejected";
      else if (blockers.length || JSON.stringify(d.parents) !== JSON.stringify(parents)) {
        row.status = "blocked";
        for (const [i, id] of request.needs.entries())
          if (parents[i] !== d.parents[i] && !blockers.includes(id)) blockers.push(id);
      }
      else if (d.from > now || !await authenticate(request, item, request.needs.map(id => latest.get(id)!.decision)))
        row.status = "unverified";
      else row.status = d.synthetic ? "synthetic" : "accepted";
    }
    rows.set(request.id, row);
  }
  return [...rows.values()];
}
