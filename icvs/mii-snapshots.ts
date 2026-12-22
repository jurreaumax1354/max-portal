import type { Registry } from "./mmos/acquisition.js";
import type { IntakeAssessment } from "./mmos/supply.js";
import { qualificationGates } from "../portal-os/revenue-activation.js";
import type { Phase } from "./mii-space-execution.js";
// Transport-independent contract. Supplied references are never fetched and a
// supplied verification label is never treated as a runtime attestation.
export const snapshotSchema = "mii.snapshot.v1";
export const localSnapshotEnvironment = "portal-os1-local";
export const commercialStages = ["CAPABILITY", "OUTPUT", "EVIDENCE", "RIGHTS", "QUALIFICATION",
  "PACKAGING", "PRICING", "DISTRIBUTION", "DELIVERY", "ATTRIBUTION"] as const;
const commercialKinds = ["physical", "digital", "licensing", "software", "service", "research", "artwork", "experience", "other"] as const;
const categories = ["architecture", "component", "data-contract", "commercial", "distribution", "delivery", "repository", "implementation", "infrastructure", "interface", "integration", "verification",
  "workflow", "operation", "counterpart", "ownership", "provenance", "rights", "permission", "defect", "blocker"] as const;
const targetCategories = ["founder-directive", "architecture", "functional", "operational", "counterpart",
  "interoperability", "industry", "legal", "regulatory", "security", "commercial"] as const;
const observations = ["observed", "declared", "unknown", "inferred", "unverified"] as const;
const states = ["implemented", "partial", "nonconforming", "missing", "blocked", "unknown"] as const;
const operationKinds = ["registered-check", "private-proof", "queue-project", "reviewed-project", "commercial-intake", "research-demonstration", "marketplace-environment", "manual"] as const;
export type Gap = "SATISFIED" | "PARTIALLY_SATISFIED" | "MISSING" | "NONCONFORMING" | "BLOCKED" | "UNVERIFIED";

export type Scope = { environment: string; project: string };
type Provenance = { ref: string; issuer: string; status: (typeof observations)[number] };
type Envelope = { schema: typeof snapshotSchema; id: string; version: string; scope: Scope; provenance: Provenance };
export type SourceFact = {
  id: string; scope: Scope; requirement: string; category: (typeof categories)[number]; state: (typeof states)[number];
  detail: string; provenance: Provenance;
  repository?: { id: string; branch?: string; commit?: string; tree?: string; dirty?: boolean };
};
export type Supply = ReturnType<typeof parseSupply>;
type Operation = { supply?: Supply; kind: (typeof operationKinds)[number]; ref: string; outputKind?: (typeof commercialKinds)[number] };
export type Requirement = {
  id: string; scope: Scope; category: (typeof targetCategories)[number]; intent: string; authority: Provenance;
  dependsOn: string[]; priority: number; operation: Operation; acceptance: string; authorization?: string;
};
export type SourceSnapshot = Envelope & { kind: "source"; facts: SourceFact[] };
export type TargetSnapshot = Envelope & { kind: "target"; requirements: Requirement[] };

function obj(value: unknown, keys: string, required = keys): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected snapshot object");
  const row = value as Record<string, unknown>;
  if (Object.keys(row).some(key => !keys.split(" ").includes(key)) ||
      required.split(" ").some(key => !Object.hasOwn(row, key))) throw new Error("Invalid snapshot fields");
  return row;
}
const ref = (value: unknown) => {
  if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9:/@._#-]{0,159}$/.test(value))
    throw new Error("Invalid snapshot reference");
  return value;
};
const text = (value: unknown) => {
  if (typeof value !== "string" || !value.trim() || value.length > 700) throw new Error("Invalid snapshot description");
  return value;
};
function oneOf<T extends string>(value: unknown, values: readonly T[]): T {
  const result = values.find(item => item === value);
  if (!result) throw new Error("Invalid snapshot classification");
  return result;
}
function list<T>(value: unknown, max: number, parse: (entry: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > max) throw new Error("Snapshot section exceeds its bound");
  return value.map(parse);
}
function scope(value: unknown): Scope {
  const row = obj(value, "environment project");
  return { environment: ref(row.environment), project: ref(row.project) };
}
function provenance(value: unknown): Provenance {
  const row = obj(value, "ref issuer status");
  return { ref: ref(row.ref), issuer: ref(row.issuer), status: oneOf(row.status, observations) };
}
function unique(values: readonly string[]) {
  if (new Set(values).size !== values.length) throw new Error("Duplicate snapshot identity or dependency");
}
function fact(value: unknown): SourceFact {
  const row = obj(value, "id scope requirement category state detail provenance repository", "id scope requirement category state detail provenance");
  const repository = row.repository === undefined ? undefined : obj(row.repository, "id branch commit tree dirty", "id");
  const oid = (id: unknown) => {
    const value = ref(id);
    if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value)) throw new Error("Invalid repository object identity");
    return value;
  };
  if (repository?.dirty !== undefined && typeof repository.dirty !== "boolean") throw new Error("Invalid working-tree status");
  return { id: ref(row.id), scope: scope(row.scope), requirement: ref(row.requirement), category: oneOf(row.category, categories),
    state: oneOf(row.state, states), detail: text(row.detail), provenance: provenance(row.provenance),
    ...(repository && { repository: { id: ref(repository.id),
      ...(repository.branch !== undefined && { branch: ref(repository.branch) }),
      ...(repository.commit !== undefined && { commit: oid(repository.commit) }),
      ...(repository.tree !== undefined && { tree: oid(repository.tree) }),
      ...(typeof repository.dirty === "boolean" && { dirty: repository.dirty }),
    } }) };
}
function parseSupply(value: unknown) {
  const row = obj(value, "version output digest territory usage channel from until delivery evidence");
  const time = (n: unknown) => {
    if (typeof n !== "number" || !Number.isSafeInteger(n) || n <= 0) throw Error("Invalid supply time");
    return n;
  };
  const digest = (hash: unknown) => {
    if (typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) throw Error("Expected SHA-256");
    return hash;
  };
  const evidence = list(row.evidence, 9, input => {
    const item = obj(input, "gate output digest producer status expires review", "gate output digest producer status expires");
    const review = item.review === undefined ? null : obj(item.review, "ref reviewer delegation decision at");
    return { gate: oneOf(item.gate, qualificationGates), output: ref(item.output), digest: digest(item.digest),
      producer: ref(item.producer), status: oneOf(item.status, ["declared", "synthetic", "disputed"] as const),
      expires: time(item.expires), ...(review && { review: { ref: ref(review.ref), reviewer: ref(review.reviewer),
        delegation: ref(review.delegation), decision: oneOf(review.decision, ["accept", "reject"] as const), at: time(review.at) } }) };
  });
  unique(evidence.map(item => item.gate));
  const from = time(row.from), until = time(row.until);
  if (from >= until) throw Error("Invalid rights interval");
  return { version: ref(row.version), output: ref(row.output), digest: digest(row.digest),
    territory: ref(row.territory), usage: ref(row.usage), channel: ref(row.channel),
    from, until, delivery: ref(row.delivery), evidence };
}

function requirement(value: unknown): Requirement {
  const row = obj(value, "id scope category intent authority dependsOn priority operation acceptance authorization",
    "id scope category intent authority dependsOn priority operation acceptance");
  const op = obj(row.operation, "kind ref outputKind supply", "kind ref");
  const kind = oneOf(op.kind, operationKinds);
  if (op.supply !== undefined && kind !== "commercial-intake") throw Error("Supply requires commercial intake");
  if ((kind === "commercial-intake") !== (op.outputKind !== undefined)) throw new Error("Invalid commercial output kind");
  if (typeof row.priority !== "number" || !Number.isSafeInteger(row.priority) || row.priority < 0 || row.priority > 100)
    throw new Error("Invalid requirement priority");
  const dependsOn = list(row.dependsOn, 24, ref);
  unique(dependsOn);
  return { id: ref(row.id), scope: scope(row.scope), category: oneOf(row.category, targetCategories),
    intent: text(row.intent), authority: provenance(row.authority), dependsOn, priority: row.priority,
    operation: { kind, ref: ref(op.ref), ...(op.supply !== undefined && { supply: parseSupply(op.supply) }), ...(op.outputKind !== undefined && { outputKind: oneOf(op.outputKind, commercialKinds) }) },
    acceptance: text(row.acceptance), ...(row.authorization !== undefined && { authorization: text(row.authorization) }) };
}
export function parseSnapshots(sourceInput: unknown, targetInput: unknown): { source: SourceSnapshot; target: TargetSnapshot } {
  const s = obj(sourceInput, "schema kind id version scope provenance facts");
  const t = obj(targetInput, "schema kind id version scope provenance requirements");
  const envelope = (row: Record<string, unknown>): Envelope => ({
    schema: oneOf(row.schema, [snapshotSchema]), id: ref(row.id), version: ref(row.version), scope: scope(row.scope),
    provenance: provenance(row.provenance),
  });
  const source: SourceSnapshot = { ...envelope(s), kind: oneOf(s.kind, ["source"]), facts: list(s.facts, 96, fact) };
  const target: TargetSnapshot = { ...envelope(t), kind: oneOf(t.kind, ["target"]), requirements: list(t.requirements, 24, requirement) };
  if (source.id === target.id || !sameScope(source.scope, target.scope) || !target.requirements.length)
    throw new Error("Snapshots need separate identities and the same initiative scope; target must have requirements");
  unique(source.facts.map(item => item.id));
  unique(target.requirements.map(item => item.id));
  unique(target.requirements.filter(item => item.operation.kind === "commercial-intake")
    .map(item => JSON.stringify([item.scope, item.operation.ref])));
  dependencyOrder(target.requirements);
  return { source, target };
}

// One dependency validator for snapshot requirements and their subordinate inputs.
export function dependencyOrder<T extends { id: string; dependsOn: string[] }>(items: T[]): T[] {
  unique(items.map(item => item.id));
  const ordered: T[] = [];
  const byId = new Map(items.map(item => [item.id, item]));
  const visiting = new Set<string>(), visited = new Set<string>();
  function visit(id: string) {
    if (visited.has(id)) return;
    const item = byId.get(id);
    if (!item || visiting.has(id)) throw new Error("Target graph has unknown or cyclic dependencies");
    visiting.add(id);
    item.dependsOn.forEach(visit);
    visiting.delete(id);
    visited.add(id);
    ordered.push(item);
  }
  items.forEach(item => visit(item.id));
  return ordered;
}

export function sameScope(a: Scope, b: Scope) {
  return a.environment === b.environment && a.project === b.project;
}

export function reconcileSnapshots(source: SourceSnapshot, target: TargetSnapshot) {
  return [...target.requirements].sort((a, b) => b.priority - a.priority).map(requirement => {
    const claims = source.facts.filter(item => item.requirement === requirement.id && sameScope(item.scope, requirement.scope));
    const observed = claims.filter(item => item.provenance.status === "observed");
    const declared = new Set(observed.map(item => item.state));
    const gap: Gap = requirement.authorization || declared.has("blocked") ? "BLOCKED"
      : declared.size > 1 || declared.has("nonconforming") ? "NONCONFORMING"
      : declared.has("partial") ? "PARTIALLY_SATISFIED"
      : !claims.length || declared.has("missing") ? "MISSING" : "UNVERIFIED";
    const conflict = declared.size > 1;
    const action = requirement.authorization || gap === "BLOCKED" ? "authorise"
      : conflict ? "resolve-conflict" : gap === "NONCONFORMING" ? "correct"
      : gap === "MISSING" ? "implement" : gap === "PARTIALLY_SATISFIED" ? "integrate" : "verify";
    return { requirement, action, conflict, claims: claims.map(item => item.id), duplicateClaims: observed.length > 1, gap };
  });
}

export type SnapshotNode = ReturnType<typeof reconcileSnapshots>[number];
export type NodeResult = {
  requirementId: string; gap: Gap; state: "passed" | "blocked" | "failed";
  evidence: string; ref?: string; observedAt: string; disposition: "reused" | "executed" | "waiting";
  outputRefs?: string[];
  artifacts?: IntakeAssessment["artifacts"];
  runtimeProof?: import("./mmos/runtime.js").RuntimeProof;
  intake?: IntakeAssessment;
  deliveryAudit?: string[];
  execution?: { target: string; adapter: string; phase: Phase; workflowId?: string; executionId?: string };
  commercial?: {
    offering: string; outputKind: NonNullable<Operation["outputKind"]>; authority: "MAX-REVENUE-WP003";
    completedOutputRefs: string[];
    gates: readonly string[];
    stages: { stage: (typeof commercialStages)[number]; status: "REFERENCED" | "HELD" }[];
  };
};
export type SnapshotIdentity = Pick<Envelope, "id" | "version" | "scope" | "provenance"> & { digest: string };
export type SnapshotRunView = {
  acquisition?: Registry;
  id: string; source: SnapshotIdentity; target: SnapshotIdentity;
  graph: (SnapshotNode & { sourceEvidence: SourceFact[]; result?: NodeResult })[];
  status: "partial" | "blocked" | "complete" | "pending"; observedAt: string;
};
