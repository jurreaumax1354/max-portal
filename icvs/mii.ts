import type { GeosProof } from "./geos-proof.js";
import { academyEvidenceRequests, academyQualification } from "./mii-readiness.js";
import moduleIndex from "../registries/modules/index.json";
import icvIndex from "../registries/icvs/index.json";
import topology from "../registries/topology/topology.json";
import sports from "../registries/modules/max-sport.json";
import report from "../registries/workflows/report-generation.json";
import { listModules } from "../services/api-gateway/src/modules/catalog.js";

export const priority = {
  objective: "First qualified MAX commercial offering",
  candidate: academyQualification.title,
  authority: "MAX-REVENUE-WP003",
  gates: academyEvidenceRequests.map(gate => gate.gate),
  lastVerifiedCommercialGates: 0,
  evidenceBasis: "Consolidated local Marketplace review; no independent commercial evidence supplied.",
};

export type TargetKind = "space" | "project" | "domain" | "wing" | "application" | "module" | "service" | "icv" | "workflow" | "infrastructure" | "capability" | "product";

export interface Space {
  kind?: TargetKind; // Older persisted receipts do not include kind.
  label?: string;
  id: string;
  aliases: string[];
  dependencies: string[];
  baseline: { summary: string; sources: string[]; verifiedTree?: string };
  future: { summary: string; source: string; acceptance: string[] } | null;
  delta: { requirement: string; dependency: "architecture" | "implementation" | "contract" | "infrastructure" | "evidence" | "approval";
    category?: "authorised-dataset" | "missing-registration" }[];
}

function declaration(id: string, kind: TargetKind, source: string): Space {
  return {
    id: id.toUpperCase(), kind, aliases: [], dependencies: [],
    baseline: { summary: "Identity declared; authoritative implementation and operating evidence have not been reconciled.", sources: [source] },
    future: null,
    delta: [{ requirement: "Reconcile the authoritative specification and bind approved checks for this target.", dependency: "architecture" }],
  };
}

const declared = new Map<string, Space>();
for (const id of moduleIndex.modules) {
  const space = declaration(id, "module", "registries/modules/index.json");
  declared.set(space.id, space);
}
for (const module of listModules()) {
  const source = module.id === sports.id ? "registries/modules/max-sport.json" : "services/api-gateway/src/modules/catalog.ts";
  const space = declaration(module.id, module.domain ? "domain" : "module", source);
  const prior = declared.get(space.id);
  declared.set(space.id, {
    ...space, aliases: module.aliases ?? [], dependencies: module.dependencies.map(id => id.toUpperCase()),
    baseline: { summary: `Catalog availability: ${module.availability}. This declaration does not establish runtime or deployment.`,
      sources: [...new Set([...(prior?.baseline.sources ?? []), source])] },
    future: {
      summary: module.domain ? `${module.description}: ${module.capabilities?.join(", ")}.`
        : module.availability === "READ_ONLY" ? module.description : `Declared ${module.category.toLowerCase()} module; detailed scope unverified.`,
      source, acceptance: ["Verify the approved capability contracts and integration evidence."],
    },
  });
}
for (const node of topology.nodes) {
  const id = node.id.toUpperCase();
  if (id === "MAX-SPORT") continue; // Legacy spelling is already a Catalog alias.
  if (!declared.has(id)) declared.set(id, declaration(id, "infrastructure", "registries/topology/topology.json"));
}
for (const id of icvIndex.icvs) {
  const entry = declaration(id, "icv", "registries/icvs/index.json");
  declared.set(entry.id, { ...entry, delta: [
    { requirement: "Confirm the responsible ICV administrator and register the declared identity with its authorised role.",
      dependency: "approval", category: "missing-registration" },
    { requirement: "Validate an active assignment, operating mode and executor through the existing governed workflow.",
      dependency: "contract" },
  ] });
}
const reportTarget = declaration(report.id, "workflow", "registries/workflows/report-generation.json");
declared.set(reportTarget.id, {
  ...reportTarget,
  baseline: { summary: "Portal classifies a supported report request and exposes the ordered ICV proposal without starting execution.",
    sources: ["registries/workflows/report-generation.json", "apps/worker/src/routes/ecosystem-routing.ts"] },
  dependencies: report.sequence.map(id => id.toUpperCase()),
  future: { summary: `Declared ${report.aggregation} workflow with ${report.output} output.`,
    source: reportTarget.baseline.sources[0]!, acceptance: ["Verify the ordered ICV stages, reviewed inputs, output and authorisation."] },
  delta: [{ requirement: "Supply the approved report inputs, active assignments and execution authority before starting the workflow.", dependency: "approval" }],
});
for (const service of sports.services) {
  const entry = declaration(`${sports.id}:${service}`, "service", "registries/modules/max-sport.json");
  declared.set(entry.id, {
    ...entry, dependencies: [sports.id.toUpperCase()],
    future: { summary: `Declared ${service} service for the sports domain; operational contract unverified.`,
      source: entry.baseline.sources[0]!, acceptance: ["Verify the service contract, source and authorised runtime."] },
  });
}
const compute = declared.get("MAX-COMPUTE");
if (compute) declared.set(compute.id, { ...compute, kind: "infrastructure",
  baseline: { ...compute.baseline, sources: [...compute.baseline.sources, "registries/topology/topology.json"] },
});

// Reconcile declarations without promoting adjacent software or a proposed
// architecture to an authorised engine. These are explicit next requirements.
const architectureGaps = [
  ["MAX-LAW", "docs/architecture/umbrella-constitution.md", "Identify the accountable legal-domain owner, approved jurisdiction and canonical operating specification."],
  ["MAX-PRIVATE", "docs/architecture/max-sovereign-roadmap.md", "Approve the private-vault trust boundary, custodian, data-handling requirements and authorised storage."],
  ["MAX-QUANTUM", "docs/architecture/max-shared-engine-architecture.md", "Confirm the quantum compute owner, interface and independent acceptance criteria before connecting any backend."],
  ["MAX-REALITY", "docs/architecture/beemax-foundational-architecture-v0.1.md", "Approve the representation inputs, validation criteria and source lineage; rendering alone does not establish correctness."],
  ["MAX-MATH", "docs/architecture/MAX-REPOSITORY-OWNERSHIP-ADR.md", "Confirm implementation ownership and the validated numerical contracts before registering a domain executor."],
  ["MAX-VIEW", "docs/architecture/beemax-foundational-architecture-v0.1.md", "Approve the shared observation inputs, viewpoint semantics and presentation contract beyond existing product viewers."],
  ["MAX-RENDER", "docs/architecture/max-shared-engine-architecture.md", "Confirm the shared scene, camera, renderer and XR adapter interfaces and validation criteria."],
] as const;
for (const [id, source, requirement] of architectureGaps) {
  const entry = declared.get(id);
  if (entry) declared.set(id, { ...entry,
    baseline: { ...entry.baseline, sources: [...entry.baseline.sources, source] },
    delta: [{ requirement, dependency: "architecture" }],
  });
}

const described: Space[] = [
  {
    id: "MAX-COMPUTE", kind: "infrastructure", aliases: [], dependencies: ["PORTAL-OS1"],
    baseline: { summary: "The existing Portal gateway reports Worker, database and stored process health; no remote compute provider was verified.",
      sources: ["apps/worker/src/operations.ts", "services/api-gateway/src/routes/runtime.ts"] },
    future: { summary: "Verify the proposed governed compute boundary, including job capacity, quotas and telemetry.",
      source: "docs/architecture/max-sovereign-roadmap.md",
      acceptance: ["Check local runtime health.", "Verify an approved compute binding, capacity and failure recovery against real telemetry."] },
    delta: [{ requirement: "Confirm the owning compute runtime and provision approved quotas, instrumentation and provider bindings.", dependency: "infrastructure" }],
  },
  {
    id: "MAX-KNOWLEDGE", kind: "module", aliases: [], dependencies: ["PORTAL-OS1"],
    baseline: { summary: "The private gateway exposes an owner-scoped read-only knowledge source projection.",
      sources: ["apps/worker/src/gateway.ts", "services/api-gateway/src/routes/knowledge.ts"] },
    future: { summary: "Use governed knowledge exchange and maintain provable source rights and provenance.",
      source: "docs/architecture/max-ecosystem-tracker.md",
      acceptance: ["Verify authorised source reads.", "Require provenance and ownership for any indexing or verification binding."] },
    delta: [
      { requirement: "Approve indexing and verification contracts, source permissions and review authority.", dependency: "contract" },
      { requirement: "Bind authorised corpus providers with evidence of version, access and retention.", dependency: "evidence", category: "authorised-dataset" },
    ],
  },
  {
    id: "MAX-REASONING", kind: "module", aliases: [], dependencies: ["BEMAX"],
    baseline: { summary: "BEEMAX already assembles bounded context and attributes evidence through its provider interface.",
      sources: ["apps/worker/src/bemax/reasoning/context-reasoner.ts"] },
    future: { summary: "Shared reasoning for cross-ICV coordination with evidence, uncertainty and decision authority.",
      source: "docs/architecture/beemax-foundational-architecture-v0.1.md",
      acceptance: ["Exercise the no-network attribution slice.", "Verify the approved provider and cross-domain decision and evidence contracts."] },
    delta: [{ requirement: "Approve cross-ICV interfaces, reasoning evidence requirements and provider binding before expansion.", dependency: "contract" }],
  },
  {
    id: "MAX-FINANCE", kind: "module", aliases: [], dependencies: [],
    baseline: { summary: "The MAX-FINANCE identity is declared. WP003 provides a reusable local scenario-accounting slice; no general financial runtime is verified.",
      sources: ["registries/modules/index.json", "portal-os/revenue-activation.ts"] },
    future: { summary: "Preserve the governed separation of forecasts and actual financial evidence; MAX-FINANCE operating scope still requires authority.",
      source: "docs/PORTAL_OS1_ARCHITECTURE_AUTHORITY.md",
      acceptance: ["Run the existing expense, contribution and revenue separation checks.", "Establish canonical scope before any live financial integration."] },
    delta: [{ requirement: "Confirm canonical MAX-FINANCE ownership and approved finance, ledger and settlement interfaces.", dependency: "architecture" }],
  },
  {
    id: "MAX-CORE", aliases: [], dependencies: [],
    baseline: { summary: "Shared simulation, state, event and runtime primitives.", sources: ["max-core/index.ts", "max-core/world/proof.ts"] },
    future: { summary: "Shared portable foundation for MAX modules.", source: "docs/architecture/MAX-SHARED-FOUNDATION-ADR.md",
      acceptance: ["Exercise shared simulation and physics on a deterministic fixture.", "Verify each consumer before operational adoption."] },
    delta: [{ requirement: "Verify shared contract adoption in connected runtime environments.", dependency: "evidence" }],
  },
  {
    id: "MAX-PHYSICS", kind: "module", aliases: [], dependencies: ["MAX-CORE"],
    baseline: { summary: "MAX-CORE implements deterministic collision and movement in the World lab grid.", sources: ["max-core/world/proof.ts"] },
    future: { summary: "Locally recoverable slice: use shared physics through the existing proof-world interface.",
      source: "docs/architecture/persistent-world-proof.md",
      acceptance: ["Replay clear movement and collisions.", "Confirm the authoritative physics scope beyond the grid before adding models."] },
    delta: [{ requirement: "Reconcile the domain physics model, fidelity targets and approved validation data.", dependency: "architecture" }],
  },
  {
    id: "MAX-ONTOLOGY", kind: "module", aliases: [], dependencies: ["MAX-CORE"],
    baseline: { summary: "MAX-CORE provides an in-memory ontology registry for typed parent relationships.", sources: ["max-core/ontology/OntologyRegistry.ts"] },
    future: { summary: "Locally recoverable slice: reuse the shared type registry and confirm approved interoperability.",
      source: "docs/architecture/MAX-SHARED-FOUNDATION-ADR.md",
      acceptance: ["Verify declared parent relationships.", "Verify an approved cross-space ontology and its ownership before publishing it."] },
    delta: [{ requirement: "Confirm the canonical domain vocabulary, ownership, versioning and provenance contract.", dependency: "contract" }],
  },
  {
    id: "MAX-IDENTITY", kind: "module", aliases: [], dependencies: [],
    baseline: { summary: "Portal staff sessions and Marketplace customer sessions have distinct storage and authorization paths.",
      sources: ["apps/worker/src/access.ts", "apps/worker/src/customer-auth.ts", "tests/acceptance/identity-isolation.spec.ts"] },
    future: { summary: "Maintain separate security domains and require explicit cross-space interfaces.",
      source: "docs/architecture/MAX-FOUNDATION-006.md",
      acceptance: ["Verify separate session schemas and exercise rejection across domains.", "Confirm hosted identity and environment boundaries separately."] },
    delta: [{ requirement: "Approve and verify hosted identity bindings and physically isolated Marketplace storage.", dependency: "infrastructure" }],
  },
  {
    id: "MAX-GOVERNANCE", kind: "module", aliases: [], dependencies: ["PORTAL-OS1"],
    baseline: { summary: "Portal has governed project reviews, actor-scoped audit and distinct staff permissions.",
      sources: ["apps/worker/src/routes/projects.ts", "apps/worker/src/access.ts", "tests/rbac/permissions.spec.ts"] },
    future: { summary: "Route operating decisions through the existing review authority of each space.",
      source: "docs/PORTAL_OS1_ARCHITECTURE_AUTHORITY.md",
      acceptance: ["Verify the review and audit storage contract.", "Independently verify governed integration with each activated space."] },
    delta: [{ requirement: "Confirm allowed mandates and obtain approval for environment-specific operating actions.", dependency: "approval" }],
  },
  {
    id: "MAX-MEMORY", kind: "module", aliases: [], dependencies: ["BEMAX"],
    baseline: { summary: "BEEMAX has an owner-scoped store for memory nodes.",
      sources: ["apps/worker/src/routes/bemax-console.ts", "apps/worker/d1/migrations/0015_bemax_memory_graph_enrichment.sql"] },
    future: { summary: "Reuse scoped memory through the existing authenticated Portal interface.",
      source: "docs/architecture/max-institute-command-plane.md",
      acceptance: ["Verify storage includes a required owner.", "Verify a governed memory boundary before connecting other spaces."] },
    delta: [{ requirement: "Confirm the shared memory scope, retention and provenance requirements.", dependency: "contract" }],
  },
  {
    id: "PORTAL-OS1", aliases: ["portal", "max-portal"], dependencies: [],
    baseline: { summary: "Private staff command, project and governance paths.", sources: ["apps/worker/src/index.ts", "apps/worker/src/routes/projects.ts"] },
    future: { summary: "Governed command plane for MAX.", source: "docs/PORTAL_OS1_ARCHITECTURE_AUTHORITY.md",
      acceptance: ["Verify project and review storage.", "Verify independent authority when integrating other MAX spaces."] },
    delta: [{ requirement: "Verify hosted governance and integration against an approved environment.", dependency: "approval" }],
  },
  {
    id: "MAX-SIM", aliases: ["simulation"], dependencies: ["MAX-CORE", "PORTAL-OS1"],
    baseline: { summary: "Scenario reads and a deterministic local simulation runtime.", sources: ["apps/worker/src/max-sim.ts", "max-core/world/proof.ts"] },
    future: { summary: "Reusable scenario and replay capability for MAX domains.", source: "docs/architecture/max-sim-identity-proposal.md",
      acceptance: ["Exercise local simulation and scenario storage checks.", "Verify governed, durable domain runs before declaring operational readiness."] },
    delta: [{ requirement: "Establish accepted inputs and replay evidence for durable domain scenarios.", dependency: "contract" }],
  },
  {
    id: "MAX-MARKETPLACE", kind: "application", aliases: ["marketplace"], dependencies: ["PORTAL-OS1", "MAX-CHESS"],
    baseline: { summary: "Consolidated local storefront, customer checkout, entitlement and fulfilment evidence; synthetic commerce only.",
      sources: ["apps/marketplace/", "apps/worker/src/marketplace-worker.ts", "scripts/test-marketplace-commerce.sh"],
      verifiedTree: "a853bcf213f80da44d8c63a67c8f29e7518d910b" },
    future: { summary: "Customer commerce with an independent security boundary and auditable settlement.",
      source: "docs/architecture/max-marketplace-portal.md", acceptance: ["Verify catalogue and commerce storage.", "Verify isolated infrastructure and governed cross-space interfaces.", "Collect genuine evidence for all nine commercial gates."] },
    delta: [
      { requirement: "Provision and verify isolated Marketplace infrastructure.", dependency: "infrastructure" },
      { requirement: "Approve booking, vendor beneficiary and payout contracts.", dependency: "contract" },
      { requirement: "Obtain independent WP003 evidence and Governor and Founder release authority.", dependency: "approval" },
    ],
  },
  {
    id: "MAX-CHESS", aliases: ["chess", "endgame-study", academyQualification.candidateId], dependencies: [],
    baseline: { summary: "Playable chess and two Academy drills. The private candidate passed synthetic delivery.",
      sources: ["apps/marketplace/src/chess/AcademyDrill.tsx", "tests/integration/marketplace-artifacts.spec.ts"],
      verifiedTree: "a853bcf213f80da44d8c63a67c8f29e7518d910b" },
    future: { summary: "Verified playable experience and approved Academy release.",
      source: "MAX-CHESS-REMEDIATION-002/RELEASE-READINESS.md",
      acceptance: ["Validate the existing Academy lessons.", "Approve the final release and qualify it through WP003."] },
    delta: [{ requirement: "Verify original ownership and rights, and supply a signed-off release, demand, quote and fulfilment evidence.", dependency: "evidence" }],
  },
  {
    id: "MAX-VIRTUAL", aliases: ["world lab"], dependencies: ["MAX-CORE", "PORTAL-OS1"],
    baseline: { summary: "Owner-scoped fictional worlds can be created, persisted and opened in the existing World lab.",
      sources: ["apps/worker/src/proof-worlds.ts", "max-core/world/proof.ts"] },
    future: { summary: "Persistent virtual spaces using shared physics and simulation.",
      source: "docs/architecture/persistent-world-proof.md",
      acceptance: ["Create and reopen a private fictional proof world.", "Verify full virtual space integration under approved operating conditions."] },
    delta: [{ requirement: "Approve broader virtual space integration after the isolated proof.", dependency: "approval" }],
  },
  {
    id: "MAX-MEDIA", kind: "domain", aliases: [], dependencies: ["PORTAL-OS1"],
    baseline: { summary: "Actor-owned discovery and reviewed development projects.",
      sources: ["apps/worker/src/routes/projects.ts", "docs/engineering/MAX_LAYER_DISCOVERY.md"] },
    future: { summary: "Develop approved media concepts through governed research, planning and review.",
      source: "docs/engineering/MAX_LAYER_DISCOVERY.md", acceptance: ["Verify the discovery and project link schema.", "Approve source and executor use for each project."] },
    delta: [{ requirement: "Use the existing owner-initiated project lifecycle and approvals before running research or publishing.", dependency: "approval" }],
  },
  {
    id: "MAX-GAMES", kind: "domain", aliases: [], dependencies: ["PORTAL-OS1", "MAX-CORE"],
    baseline: { summary: "Games workspace, local prototype and reviewed Factory handoff.",
      sources: ["apps/pages/src/pages/MaxGames.tsx", "icvs/games-project-plan.ts", "apps/selene_wanderer/"] },
    future: { summary: "Develop and verify playable games with governed Factory handoffs.",
      source: "docs/architecture/max-games-production-pipeline.md", acceptance: ["Verify the handoff schema.", "Obtain packaged gameplay evidence and release approval."] },
    delta: [{ requirement: "Verify gameplay and artefacts across approved target hosts before release.", dependency: "evidence" }],
  },
  {
    id: "MAX-INSTITUTE", kind: "wing", aliases: [], dependencies: ["PORTAL-OS1"],
    baseline: { summary: "Institute workspace and documented governance scope.",
      sources: ["apps/pages/src/pages/Institute.tsx", "docs/architecture/max-institute-command-plane.md"] },
    future: { summary: "Institute governance and standards through the existing private command plane.",
      source: "docs/architecture/max-institute-command-plane.md", acceptance: ["Reconcile the registered division and approved governance interfaces."] },
    delta: [{ requirement: "Confirm the Institute operating scope and its approved execution adapter.", dependency: "approval" }],
  },
  {
    id: "MAX-SPORTS", kind: "domain", aliases: [], dependencies: [],
    baseline: { summary: "Local sports gateway, records and simulation read paths. Live provider operation remains unverified.",
      sources: ["registries/modules/max-sport.json", "apps/worker/src/routes/sports.ts"] },
    future: { summary: "Sports analytics, forecasting and recruiting with governed evidence.",
      source: "registries/modules/max-sport.json", acceptance: ["Verify the bound sports data schema and authoritative dependencies.", "Verify provider inputs, permissions and outputs before activation."] },
    delta: [{ requirement: "Resolve source rights and verify the real provider and operating model.", dependency: "evidence" }],
  },
  {
    id: "BEMAX", label: "BEEMAX", kind: "service", aliases: ["BEEMAX"], dependencies: ["PORTAL-OS1"],
    baseline: { summary: "Private staff command proposals and events.",
      sources: ["apps/worker/src/routes/bemax-commands.ts", "docs/bemax/README.md"] },
    future: { summary: "Governed inference and workflow assistance through approved provider and tool boundaries.",
      source: "docs/bemax/README.md", acceptance: ["Verify the command proposal and audit schema.", "Approve provider and tool execution independently."] },
    delta: [{ requirement: "Verify the approved provider, tool and review path before starting a live action.", dependency: "approval" }],
  },
  {
    id: "PORTAL-API-GATEWAY", kind: "service", aliases: ["api gateway"], dependencies: ["PORTAL-OS1"],
    baseline: { summary: "Gateway routes and Worker adapters are present in the connected repository.",
      sources: ["apps/worker/src/gateway.ts", "services/api-gateway/src/routes/index.ts"] },
    future: { summary: "Approved interoperability with the Portal gateway and explicit capability bindings.",
      source: "docs/architecture/ux/MAX-INTEROPERABILITY-INTERFACE-MAP.md",
      acceptance: ["Verify local bindings and role-scoped behaviour.", "Approve any external service bindings."] },
    delta: [{ requirement: "Verify additional integrations with the approved bindings and authority of each consumer.", dependency: "approval" }],
  },
  {
    id: "MAX-GEOS", aliases: ["geospatial intelligence"], dependencies: ["MAX-SIM"],
    baseline: { summary: "Portal now runs a synthetic spatial scenario. No canonical operational MAX-GEOS repository, branch, revision or dataset has been verified.",
      sources: ["icvs/geos-proof.ts", "docs/architecture/MAX-FOUNDATION-006.md"] },
    future: {
      summary: "Reconstructed scope for review: Earth observation, geographic and economic intelligence, capability and market analysis, and spatial twins and simulations.",
      source: "docs/architecture/MAX_GEOS.md",
      acceptance: [
        "Replay the synthetic spatial supply and demand scenario through MAX-CORE.",
        "Verify an authorised source, coordinate model and provenance contract.",
        "Validate spatial, commercial and operational outputs under approved conditions.",
      ],
    },
    delta: [
      { requirement: "Confirm the canonical domain repository, branch and source revision.", dependency: "architecture" },
      { requirement: "Approve geospatial data, licence, quality and interoperability contracts before connecting providers.", dependency: "contract" },
      { requirement: "Verify authorised live datasets, operating controls and independent model accuracy.", dependency: "evidence", category: "authorised-dataset" },
    ],
  },
];

const byId = new Map(declared);
for (const space of described) {
  const prior = byId.get(space.id);
  byId.set(space.id, { ...space, kind: space.kind ?? "space",
    aliases: [...new Set([...(prior?.aliases ?? []), ...space.aliases])],
    dependencies: [...new Set([...(prior?.dependencies ?? []), ...space.dependencies])],
  });
}
export const spaces = [...byId.values()];
const names = new Map<string, Space>();
for (const space of spaces) for (const name of [space.id, ...space.aliases]) {
  const key = name.toUpperCase();
  if (names.has(key)) throw new Error("Ambiguous MAX space name");
  names.set(key, space);
}

export function resolveSpace(input: string) {
  return names.get(targetCommand(input).toUpperCase());
}

export function targetCommand(input: string) {
  return input.trim().replace(/\s+BANG$/i, "").trim();
}

/** Resolve declared prerequisites once, in dependency order. No implicit execution authority. */
export function executionOrder(target: Space): Space[] {
  const visiting = new Set<string>();
  const finished = new Set<string>();
  const order: Space[] = [];
  function visit(space: Space) {
    if (visiting.has(space.id)) throw new Error("Cyclic MAX space dependency");
    if (finished.has(space.id)) return;
    visiting.add(space.id);
    for (const id of space.dependencies) {
      const dependency = names.get(id.toUpperCase()) ?? {
        ...declaration(id, "module", space.future?.source ?? space.baseline.sources[0]!),
        baseline: { summary: `Referenced by ${space.id}; no target registration was found.`, sources: [] },
        delta: [{ requirement: `Locate and confirm the authoritative registration for ${id}.`, dependency: "architecture" as const }],
      };
      visit(dependency);
    }
    visiting.delete(space.id);
    finished.add(space.id);
    order.push(space);
  }
  visit(target);
  return order;
}

export interface SpaceResult {
  space: Space;
  verification: { outcome: "passed" | "failed" | "blocked"; evidence: string; worldId?: string; geos?: GeosProof; boundary?: "registration" | "authorization" | "contract" | "runtime" };
}

export interface MiiRun {
  id: string;
  target: string;
  observedAt: string;
  status: "blocked" | "partial" | "complete";
  results: SpaceResult[];
  next?: string;
  priority: typeof priority;
  execution?: {
    targets: { id: string; status: MiiRun["status"]; next?: string; force: ReturnType<typeof import("./mii-readiness.js").readiness> }[];
    batches: number;
    widestBatch: number;
    unavailableRegistries: string[];
    truncatedRegistries: string[];
  };
}
