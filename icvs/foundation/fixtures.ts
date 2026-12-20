import { stableJson } from "../../max-core/state/value.js";
import {
  capabilities,
  bindingContract,
  type Binding,
  type Capability,
  type Catalogue,
  type Plan,
  type Scope,
  type Unit,
} from "./contracts.js";

export const fixtureScope: Scope = {
  actor: "fixture-governor",
  role: "Governor",
  environment: "synthetic-local",
  now: 100,
};
const fixtureDefinitions: {
  id: string;
  capabilities: Capability[];
  knowledge: string[];
  classification: Unit["classification"];
}[] = [
  {
    id: "fixture-archive",
    capabilities: ["research.retrieve", "data.read"],
    knowledge: ["sources", "records", "sports"],
    classification: "operational",
  },
  {
    id: "fixture-library",
    capabilities: ["research.retrieve", "data.read"],
    knowledge: ["sources", "records"],
    classification: "cognitive",
  },
  {
    id: "fixture-review",
    capabilities: ["reality.verify", "handoff.accept"],
    knowledge: ["verification"],
    classification: "verification",
  },
];

/** Hermetic test catalogue. Other contracts deliberately have no fixture executor. */
export function fixtureCatalogue(plan: Plan): Catalogue {
  const units: Unit[] = fixtureDefinitions.map((v) => ({
    id: v.id,
    version: 1,
    owner: "fixture",
    purpose: "Qualify bounded handoffs with synthetic records",
    classification: v.classification,
    lifecycle: "active",
    capabilities: v.capabilities.map((id) => ({ id, version: 1 })),
    knowledge: [...v.knowledge],
    modules: [...new Set(v.capabilities.map((id) => capabilities[id].module))],
    supervisor: "fixture-supervisor",
    environment: "synthetic-local",
    evidence: "independent-review",
  }));
  const bindings: Binding[] = units.flatMap((unit) =>
    unit.capabilities.map(({ id, version }) => ({
      id: unit.id + ":" + id,
      revision: 1,
      unit: unit.id,
      unitVersion: unit.version,
      capability: id,
      version,
      provider: "fixture-record-reader",
      environment: "synthetic-local",
      permission: capabilities[id].permission,
      input: bindingContract(id, "synthetic-local").input,
      output: bindingContract(id, "synthetic-local").output,
      verifier: bindingContract(id, "synthetic-local").verifier,
      trust: "synthetic",
    })),
  );
  return {
    units,
    bindings,
    modules: ["max-data", "max-reality", "max-governance"],
    observers: ["fixture-readiness-review"],
    issuers: ["fixture-supervisor"],
    readiness: bindings.map((b) => ({
      binding: b.id,
      revision: b.revision,
      observer: "fixture-readiness-review",
      checked: 99,
      expires: 200,
      ready: true,
      slots: 1,
    })),
    mandates: units.flatMap((unit) =>
      plan.steps.map((step) => ({
        id: unit.id + ":" + step.id,
        revision: 1,
        issuer: "fixture-supervisor",
        unit: unit.id,
        unitVersion: unit.version,
        actor: fixtureScope.actor,
        plan: plan.id,
        planRevision: stableJson(plan),
        step: step.id,
        purpose: plan.objective,
        environment: "synthetic-local",
        permissions: unit.capabilities.map(
          (c) => capabilities[c.id].permission,
        ),
        capabilities: unit.capabilities.map((c) => c.id),
        modules: unit.modules,
        knowledge: unit.knowledge,
        from: 99,
        until: 200,
        revoked: false,
        supervisor: unit.supervisor,
      })),
    ),
  };
}

const records = [
  { id: "sample:a", measure: 2 },
  { id: "sample:b", measure: 3 },
  { id: "sample:c", measure: 5 },
] as const;

export type Receipt = {
  kind: "synthetic";
  plan: string;
  step: string;
  unit: string;
  attempt: number;
  bindings: string[];
  parents: string[];
  source: "sample-table@1";
  count: number;
  total: number;
};
export type ReceiptScope = Pick<
  Receipt,
  "plan" | "step" | "unit" | "attempt" | "bindings" | "parents"
>;

/** Bounded separate adapter for tests: summarizes the frozen sample table. No ICV is invoked. */
export function readFixture(scope: ReceiptScope, environment: string): Receipt {
  if (environment !== "synthetic-local") throw Error("Fixture-only operation");
  return {
    ...scope,
    kind: "synthetic",
    source: "sample-table@1",
    count: records.length,
    total: records.reduce((sum, row) => sum + row.measure, 0),
  };
}

// Fixture-only trust snapshot. Capture once, before testing any catalogue changes.
export function fixtureReview(plan: Plan): import("./qualification.js").Review {
  const baseline = fixtureCatalogue(plan);
  return {
    authority: "fixture-supervisor",
    observer: "fixture-readiness-review",
    identities: baseline.units.map((u) => ({
      id: u.id,
      declaration: stableJson(u),
      revoked: false,
    })),
    observations: baseline.readiness.map((r) => stableJson(r)),
    grants: baseline.mandates.map((m) => stableJson(m)),
    leases: baseline.bindings.map((b) => ({
      id: b.id,
      binding: stableJson(b),
      from: 99,
      until: 180,
      revoked: false,
    })),
  };
}
