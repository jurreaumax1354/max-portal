import { spaces, resolveSpace } from "./mii.js";
import type { Requirement, Scope } from "./mii-snapshots.js";
import { localSnapshotEnvironment } from "./mii-snapshots.js";

type Kind = Exclude<Requirement["operation"]["kind"], "manual">;
export type Phase = "queued" | "executing" | "completed" | "failed" | "blocked";

type Contract = {
  acceptance: string; adapter: string; interface: string; input: string; evidence: string;
  permission: string; boundary: string; retry: string; timeout: string;
};
export const executionContracts = {
  "registered-check": {
    acceptance: "registered-check-passes", adapter: "portal-space-check.v1", interface: "verifyMiiSpace",
    input: "Canonical project scope and a matching registered space or alias.", evidence: "Observed local check or schema verification; not hosted readiness.",
    permission: "Portal Governor", boundary: "Read-only or an in-memory synthetic fixture.",
    retry: "Read-only; a passing MII checkpoint is reused.", timeout: "Bounded by the local Worker request and D1.",
  },
  "marketplace-environment": {
    acceptance: "local-marketplace-contract", adapter: "marketplace-local.v1", interface: "MII_MARKETPLACE + MII_INSTALL",
    input: "Pinned Marketplace environment requirements only: storage, catalogue, customer, isolation.",
    evidence: "Disposable schema, customer Worker responses and synthetic session checks.",
    permission: "Local Governor; explicit local writes for installation and synthetic sign-in.",
    boundary: "Disposable D1 and internal storefront only. No release, purchase or provider.",
    retry: "Reuse installed migrations and passed checkpoints.", timeout: "30 seconds per local binding request.",
  },
  "private-proof": {
    acceptance: "private-proof-exists", adapter: "world-lab-proof.v1", interface: "prepareProofWorld",
    input: "A reference within the MAX-VIRTUAL initiative.", evidence: "Owner-scoped private proof record.",
    permission: "Portal Governor and explicit local-write opt-in", boundary: "Fictional local world only, in the same initiative scope.",
    retry: "An owner/run/resource key recovers the same proof.", timeout: "Bounded by the local Worker request and D1.",
  },
  "queue-project": {
    acceptance: "governed-project-reviewed", adapter: "portal-icv-project.v1", interface: "POST /api/projects",
    input: "A capability supported by the existing project workflow, in the same initiative and exact module.",
    evidence: "Queued project reference or approved step results and final Governor review.",
    permission: "Portal Governor and explicit local-write opt-in", boundary: "Queue only; does not start provider execution.",
    retry: "Reuse the owner-scoped project by target digest and requirement ID.", timeout: "Queue request only; project lifecycle can outlast the run.",
  },
  "reviewed-project": {
    acceptance: "governed-project-reviewed", adapter: "portal-project-review.v1", interface: "Portal project review and result records",
    input: "An existing project ID owned by the Governor in the exact module.", evidence: "Fully reviewed step results and final Governor review.",
    permission: "Portal Governor and exact project ownership", boundary: "Reference-only observation of existing reviewed outputs.",
    retry: "Inspect immutable receipts; never rerun the project.", timeout: "Bounded by the local Worker request and D1.",
  },
  "commercial-intake": {
    acceptance: "wp003-nine-gates", adapter: "wp003-private-intake.v1", interface: "MAX-REVENUE-WP003 requirements",
    input: "Separate offering identity, output kind and same-scope reviewed output receipts.", evidence: "Private reference receipt with commercial gates held.",
    permission: "Portal Governor for private intake; independent evidence and Founder authority remain separate",
    boundary: "No Factory registration, publication, transaction or release.",
    retry: "Read the same references without promoting a gate.", timeout: "Bounded by the local Worker request and D1.",
  },
  "research-demonstration": {
    acceptance: "research-demonstration-result", adapter: "portal-research-demonstration.v1", interface: "POST /api/workflows — research startup",
    input: "MAX-SPORTS, fixed reference sports-research-demonstration and active research ICV.",
    evidence: "The same workflow, assignment, completed execution and stored demonstration result. No research or commercial evidence.",
    permission: "Portal Governor, local-write opt-in and explicit MAX-SPORTS research-demonstration approval for dispatch/resume",
    boundary: "Isolated loopback and demonstration mode only; no external source or provider.",
    retry: "Owner/run/requirement idempotency key and existing job leases; no fresh job on failed replay.",
    timeout: "Asynchronous startup (2-minute lease), execution (5-minute lease); progress can outlast MII request.",
  },
} as const satisfies Record<Kind, Contract>;

const checks = new Set(["MAX-CORE", "MAX-PHYSICS", "MAX-ONTOLOGY", "MAX-GEOS", "PORTAL-OS1",
  "MAX-SIM", "MAX-MARKETPLACE", "MAX-IDENTITY", "MAX-CHESS", "MAX-SPORTS", "MAX-GAMES", "MAX-INSTITUTE"]);
const projectOps = ["queue-project", "reviewed-project", "commercial-intake"] as const;
// Project/commerce operations retain their existing exact module and ownership
// gates in the Worker, including read-only reconciliation for previously owned modules.
function operations(id: string): Kind[] {
  return [...(checks.has(id) ? ["registered-check" as const] : []),
    ...(id === "MAX-MARKETPLACE" ? ["marketplace-environment" as const] : []),
    ...(id === "MAX-VIRTUAL" ? ["private-proof" as const] : []),
    ...(id === "MAX-SPORTS" ? ["research-demonstration" as const] : []),
    ...(["PORTAL-OS1", "MAX-GAMES", "MAX-CHESS", "MAX-INSTITUTE", "MAX-MARKETPLACE", "MAX-MEDIA", "MAX-SPORTS"]
      .includes(id) ? projectOps : [])];
}

export function executionTarget(scope: Scope) {
  return scope.environment === localSnapshotEnvironment ? resolveSpace(scope.project) : undefined;
}

export function supportsTargetOperation(scope: Scope, operation: Kind) {
  const space = executionTarget(scope);
  // Preserve previously supported owned project lookups; their module is
  // verified against the actual actor-scoped D1 record before trusting a result.
  if (operation === "reviewed-project" || operation === "commercial-intake") return scope.environment === localSnapshotEnvironment;
  if (operation === "queue-project") return Boolean(space);
  return !!space && operations(space.id).includes(operation);
}

export function executionTargetInventory(local: boolean, researchBlocker: string | null, marketplaceBound = false) {
  return spaces.map(space => {
    const available = operations(space.id);
    const restrictions = [!local ? "Execution requires isolated loopback development or test."
      : available.length ? "Only the listed local interfaces are approved; external and hosted execution is unbound."
        : "No target-specific local execution adapter is bound."];
    return {
      id: space.id, aliases: space.aliases, label: space.label ?? space.id, kind: space.kind ?? "space",
      environment: localSnapshotEnvironment, sourceRepository: "jurreaumax1354/max-portal",
      sourceBasis: "Declaration and local integration in this repository; does not establish repository ownership or hosted status.",
      authority: "Portal-OS1 Governor for registered local interfaces; independent or Founder authority is not delegated.",
      dependencies: space.dependencies, sourceReferences: space.baseline.sources,
      discovery: "declared" as const, access: local && available.length ? "local-governor" as const : "not-established" as const,
      restrictions, operations: available.map(kind => ({ kind, ...executionContracts[kind],
        availability: !local || (kind === "marketplace-environment" && !marketplaceBound) || (kind === "research-demonstration" && researchBlocker) ? "blocked" as const : "available" as const,
        ...(kind === "research-demonstration" && researchBlocker && { blocker: researchBlocker }),
      })),
      projectInterfaces: "Governed project records can be queued or inspected only through the existing module and ownership checks.",
    };
  });
}
export type ExecutionTarget = ReturnType<typeof executionTargetInventory>[number];
