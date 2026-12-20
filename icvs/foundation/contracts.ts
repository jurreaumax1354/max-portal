export const capabilities = {
  "research.retrieve": {
    module: "max-data",
    permission: "read:sources",
    input: "source-query@1",
    output: "cited-findings@1",
    verifier: "source-lineage@1",
  },
  "math.reason": {
    module: "max-math",
    permission: "derive:bounded",
    input: "typed-problem@1",
    output: "derivation@1",
    verifier: "independent-derivation@1",
  },
  "sim.run": {
    module: "max-sim",
    permission: "run:bounded-model",
    input: "scenario@1",
    output: "trace@1",
    verifier: "independent-replay@1",
  },
  "reality.verify": {
    module: "max-reality",
    permission: "verify:evidence",
    input: "evidence-set@1",
    output: "verdict@1",
    verifier: "independent-reference@1",
  },
  "data.read": {
    module: "max-data",
    permission: "read:dataset",
    input: "scoped-query@1",
    output: "snapshot@1",
    verifier: "source-lineage@1",
  },
  "local.inspect": {
    module: "max-core",
    permission: "read:workspace",
    input: "workspace-ref@1",
    output: "inspection@1",
    verifier: "revision-pinned@1",
  },
  "workflow.plan": {
    module: "max-governance",
    permission: "propose:plan",
    input: "objective@1",
    output: "work-plan@1",
    verifier: "dependency-review@1",
  },
  "sports.analyze": {
    module: "max-sports",
    permission: "analyze:sports",
    input: "observations@1",
    output: "sports-assessment@1",
    verifier: "observation-review@1",
  },
  "handoff.accept": {
    module: "max-governance",
    permission: "receive:evidence",
    input: "verified-references@1",
    output: "ack@1",
    verifier: "receipt-lineage@1",
  },
} as const;

export type Capability = keyof typeof capabilities;
export type Environment = "synthetic-local" | "trusted-local";
export function bindingContract(id: Capability, environment: Environment) {
  const contract = capabilities[id];
  return environment === "synthetic-local"
    ? {
        ...contract,
        input: "fixture-scope@1",
        output: "fixture-receipt@1",
        verifier: "fixture-table-oracle@1",
      }
    : contract;
}
export type Need = { capability: Capability; version: 1; knowledge: string[] };
export type Step = {
  id: string;
  description: string;
  needs: Need[];
  parents: string[];
};
export type Plan = {
  id: string;
  protocol: 1;
  objective: string;
  steps: Step[];
};
export type Unit = {
  id: string;
  version: number;
  owner: string;
  purpose: string;
  classification: "cognitive" | "operational" | "verification";
  lifecycle: "active" | "suspended" | "retired";
  capabilities: { id: Capability; version: 1 }[];
  knowledge: string[];
  modules: string[];
  supervisor: string;
  environment: Environment;
  evidence: "verified-handoff" | "independent-review";
};
export type Mandate = {
  id: string;
  revision: number;
  issuer: string;
  unit: string;
  unitVersion: number;
  actor: string;
  plan: string;
  planRevision: string;
  step: string;
  environment: Environment;
  purpose: string;
  permissions: string[];
  capabilities: Capability[];
  modules: string[];
  knowledge: string[];
  from: number;
  until: number;
  revoked: boolean;
  supervisor: string;
};
export type Binding = {
  id: string;
  revision: number;
  unit: string;
  unitVersion: number;
  capability: Capability;
  version: 1;
  provider: string;
  environment: Environment;
  permission: string;
  input: string;
  output: string;
  verifier: string;
  trust: "synthetic" | "reviewed-local";
};
export type Readiness = {
  binding: string;
  revision: number;
  observer: string;
  checked: number;
  expires: number;
  ready: boolean;
  slots: number;
};
export type Catalogue = {
  units: Unit[];
  mandates: Mandate[];
  bindings: Binding[];
  readiness: Readiness[];
  modules: string[];
  observers: string[];
  issuers: string[];
};
export type Scope = {
  actor: string;
  role: string;
  environment: Environment;
  now: number;
};
export const exact = (v: string) =>
  /^[a-zA-Z0-9][a-zA-Z0-9_.:@-]{0,119}$/.test(v);

export function validatePlan(plan: Plan) {
  if (
    plan.protocol !== 1 ||
    !exact(plan.id) ||
    !plan.objective.trim() ||
    plan.objective.length > 100 ||
    plan.steps.length < 1 ||
    plan.steps.length > 8
  )
    throw Error("Invalid plan");
  const seen = new Set<string>();
  for (const step of plan.steps) {
    if (
      !exact(step.id) ||
      seen.has(step.id) ||
      !step.description.trim() ||
      step.parents.some((parent) => !seen.has(parent)) ||
      new Set(step.parents).size !== step.parents.length ||
      step.needs.length < 1 ||
      step.needs.length > 3 ||
      new Set(step.needs.map((n) => n.capability)).size !== step.needs.length ||
      step.needs.some(
        (n) =>
          !Object.hasOwn(capabilities, n.capability) ||
          n.version !== 1 ||
          n.knowledge.some((k) => !exact(k)),
      )
    )
      throw Error("Invalid plan step");
    seen.add(step.id);
  }
  return plan;
}
