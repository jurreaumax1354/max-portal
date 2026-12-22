import { assessIntake } from "../../../../icvs/mmos/supply.js";
import { supplyCheck } from "./mii-supply-adapter.js";
import { marketplaceEnvironment, marketplaceSupplyEnvironment, marketplaceAuthorityEnvironment, marketplaceTrustEnvironment, marketplaceSourceEnvironment, marketplaceInputEnvironment, marketplaceRuntimeEnvironment, marketplaceIndependentEnvironment, marketplaceRevenueEnvironment, marketplaceOnboardingEnvironment, marketplaceDeveloperEnvironment, marketplaceAcceptanceEnvironment, marketplacePrivateGateEnvironment, marketplaceActivationEnvironment, marketplaceOperationalEnvironment, marketplaceQualificationEnvironment } from "../../../../icvs/mii-marketplace.js";
import { verifyMarketplace } from "./mii-marketplace-adapter.js";
import { commercialStages, localSnapshotEnvironment, parseSnapshots, sameScope,
  type SnapshotNode,
  type NodeResult } from "../../../../icvs/mii-snapshots.js";
import { resolveSpace } from "../../../../icvs/mii.js";
import { executionContracts, executionTarget, executionTargetInventory, supportsTargetOperation } from "../../../../icvs/mii-space-execution.js";
import { isPrivateProduct } from "../factory-authority.js";
import { literaryRegistration, literarySnapshots } from "../literary-candidate.js";
import { registerPrivateCandidate } from "../factory-registration.js";
import { qualificationGates } from "../../../../portal-os/revenue-activation.js";
import { sha256, staffIdentity, type StaffIdentity } from "../access.js";
import { readObject } from "../customer-auth.js";
import { capabilityTargets, validProjectRef } from "../project-plan.js";
import { MiiLifecycle, miiId, miiJson as json, miiKey, miiLocal, snapshotRunView, type MiiInvocation } from "../mii-lifecycle.js";
import { ensureMiiProof, runNamedMii, verifyMiiSpace } from "./mii.js";
import { projectsApi } from "./projects.js";
import { executeResearchDemonstration, researchDemonstrationBlocker } from "./mii-research-adapter.js";
import type { Env } from "../types.js";

async function reviewedProject(env: Env, actor: string, project: string, module: string) {
  return env.DB.prepare(`SELECT p.id,p.status,r.id AS reviewId,
    (SELECT COUNT(*) FROM orchestration_steps WHERE project_id=p.id) AS stepCount,
    (SELECT json_group_array(result.id) FROM orchestration_steps s
      JOIN orchestration_results result ON result.step_id=s.id
      JOIN orchestration_reviews approved ON approved.project_id=p.id AND approved.step_id=s.id AND approved.decision='approved'
      WHERE s.project_id=p.id AND s.status='completed') AS outputRefs
    FROM orchestration_projects p
    LEFT JOIN orchestration_reviews r ON r.project_id=p.id AND r.step_id IS NULL AND r.decision='approved'
    WHERE p.id=? AND p.actor=? AND p.module=?`)
    .bind(project, actor, module).first<{ id: string; status: string; reviewId: string | null; stepCount: number; outputRefs: string }>();
}

async function executeNode(request: Request, env: Env, ctx: ExecutionContext, actor: StaffIdentity, run: MiiInvocation,
  node: SnapshotNode, prerequisites: readonly NodeResult[], write: boolean, researchConsent: boolean): Promise<NodeResult> {
  const { requirement: item } = node;
  const { operation: op } = item;
  const base = { requirementId: item.id, observedAt: new Date().toISOString() };
  const blocked = (evidence: string, ref?: string): NodeResult =>
    ({ ...base, state: "blocked", gap: "BLOCKED", disposition: "waiting", evidence, ...(ref && { ref }) });
  const passed = (evidence: string, ref: string, disposition: "reused" | "executed"): NodeResult =>
    ({ ...base, state: "passed", gap: "SATISFIED", disposition, evidence, ref });
  const pending = prerequisites.filter(result => result.state !== "passed").map(result => result.requirementId);
  if (pending.length) return blocked("Prerequisites not accepted: " + pending.join(", ") +
    (item.authorization ? ". Separate authority required: " + item.authorization : ""));
  if (node.conflict) return { ...blocked("Resolve contradictory observed source states before execution."), gap: "NONCONFORMING" };
  if (item.authorization) return blocked("Separate authority required: " + item.authorization);
  if (node.gap === "BLOCKED") return blocked("The source records a blocker. Reconcile it in a new authoritative source snapshot before execution.");
  if (item.scope.environment !== localSnapshotEnvironment || run.target.scope.environment !== localSnapshotEnvironment)
    return blocked("No bound and authorised adapter for environment " + item.scope.environment + ".");
  if (item.authority.status !== "observed" || run.target.provenance.status !== "observed")
    return { ...blocked("Target authority is supplied as inferred or unverified."), gap: "UNVERIFIED" };
  if (op.kind === "manual") return { ...blocked("No registered executor for " + op.ref + "; obtain a governed capability and its acceptance evidence."),
    gap: node.gap === "MISSING" ? "MISSING" : node.gap === "NONCONFORMING" ? "NONCONFORMING" : "BLOCKED" };
  if (!supportsTargetOperation(item.scope, op.kind))
    return blocked("No approved " + op.kind + " adapter for " + item.scope.project + " in this environment.");
  if (item.acceptance !== executionContracts[op.kind].acceptance)
    return { ...blocked("This adapter can verify only its registered acceptance criterion: " + executionContracts[op.kind].acceptance), gap: "UNVERIFIED" };

  if (op.kind === "marketplace-environment") {
    if (["wp009-v1", "wp010-v1", "wp011-v1", "wp011-r2", "wp012-v1", "wp013-v1","wp014-v1","wp015-v1","wp016-v1"].includes(run.target.version) && env.MARKETPLACE_DOMAIN !== "isolated-test")
      return blocked("Start the independent isolated-test Worker profile.");
    if (op.ref === literaryRegistration.productId) {
      if (env.MARKETPLACE_DOMAIN !== "isolated-test" || !write)
        return blocked("Private registration requires isolated local write consent.");
      const result = await registerPrivateCandidate(request, env, actor, literaryRegistration);
      if (!result.ok) return blocked("Factory registration withheld: " + result.status);
      return {
        ...passed("Paused private metadata only. No manuscript bytes, price, distribution or release.", literaryRegistration.auditId,
          result.status === 201 ? "executed" : "reused"),
        commercial: { offering: op.ref, outputKind: "digital", authority: "MAX-REVENUE-WP003",
          completedOutputRefs: [], gates: [...qualificationGates],
          stages: commercialStages.map(stage => ({ stage, status: "HELD" as const })) },
      };
    }
    const localCheck = await supplyCheck(env, op.ref, prerequisites, ["wp008-v1", "wp009-v1", "wp010-v1", "wp011-v1", "wp011-r2", "wp012-v1", "wp013-v1","wp014-v1","wp015-v1","wp016-v1"].includes(run.target.version), run.target.version);
    if (localCheck) return localCheck;
    const result = await verifyMarketplace(env, op.ref, write);
    if (result.blocker !== undefined) return blocked(result.blocker);
    return passed(result.evidence, result.ref ?? op.ref, result.executed ? "executed" : "reused");
  }

  if (op.kind === "research-demonstration") {
    if (item.scope.project !== "MAX-SPORTS" || op.ref !== "sports-research-demonstration")
      return blocked("Use the canonical MAX-SPORTS ID and the fixed sports-research-demonstration interface.");
    const result = await executeResearchDemonstration(request, env, ctx, actor, run.id, item.id, write && researchConsent);
    const execution = { ...result.execution, phase: result.phase };
    if (result.phase === "completed" && result.ref)
      return { ...passed(result.evidence, result.ref, result.dispatched ? "executed" : "reused"), execution };
    return { ...blocked(result.evidence, "workflowId" in execution ? execution.workflowId : undefined), execution,
      ...(result.phase === "failed" && { state: "failed" as const, gap: "UNVERIFIED" as const }),
      ...(result.dispatched && { disposition: "executed" as const }) };
  }

  if (op.kind === "registered-check") {
    const space = resolveSpace(op.ref);
    if (!space || space.id !== item.scope.project)
      return blocked("An exact project-scoped check is not registered.");
    const check = await verifyMiiSpace(request, env, actor, space);
    return check.outcome === "passed" ? passed(check.evidence, space.id, "reused") : check.outcome === "failed"
      ? { ...blocked(check.evidence), state: "failed", gap: "UNVERIFIED" } : blocked(check.evidence);
  }
  if (op.kind === "private-proof") {
    if (item.scope.project !== "MAX-VIRTUAL" || !sameScope(run.target.scope, item.scope))
      return blocked("Private proof creation requires the MAX-VIRTUAL initiative scope.");
    const key = "mii-proof:" + await sha256(JSON.stringify([run.id, item.scope, op.ref]));
    const existing = await ensureMiiProof(env, actor, key, "MII " + op.ref.slice(0, 55), false);
    if (existing) return passed("Reused the owner-scoped private proof; no release or external operation.", existing, "reused");
    if (!write) return blocked("Governor must explicitly allow local writes for this invocation or resume.");
    const saved = await ensureMiiProof(env, actor, key, "MII " + op.ref.slice(0, 55));
    return saved ? passed("Verified an owner-scoped fictional proof persisted in the World lab.", saved, "executed")
      : blocked("Private proof limit reached or current staff session ended.");
  }
  if (op.kind === "commercial-intake") {
    const outputRefs = prerequisites.flatMap(p => {
      const parent = run.target.requirements.find(requirement => requirement.id === p.requirementId);
      return p.outputRefs && parent && sameScope(parent.scope, item.scope) &&
        (parent.operation.kind === "reviewed-project" || parent.operation.kind === "queue-project") ? p.outputRefs : [];
    });
    if (!outputRefs.length) return blocked("Commercial intake requires an approved output from an owner-scoped project in the same scope.");
    if (isPrivateProduct(op.ref))
      return blocked("Use the existing private Factory and WP003 record; snapshot intake does not alter it.");
    let intake;
    if (op.supply) {
      // Academy has a private supply interface only; no space executor or
      // general project authority is inferred from the MAX-CHESS source.
      const origin = resolveSpace(item.scope.project) || item.scope.project === "max-academy";
      if (!origin || outputRefs.length !== prerequisites.flatMap(p => p.outputRefs ?? []).length)
        return blocked("A registered origin with only same-scope output references is required.");
      const artifacts = prerequisites.flatMap(p => p.artifacts ?? []).filter(row => outputRefs.includes(row.output));
      try {
        intake = await assessIntake({ origin: item.scope, producer: actor.id, artifacts, offering: op.ref, supply: op.supply }, Date.now());
      } catch {
        return blocked("Artifact or evidence is not pinned to the reviewed origin and SHA-256 digest.");
      }
    }
    return { ...(intake && { intake }), ...blocked("Output linked for private WP003 intake. Original evidence, rights, independent reviews and explicit Founder release remain required.",
      op.ref), gap: "PARTIALLY_SATISFIED",
      commercial: { offering: op.ref, outputKind: op.outputKind!, authority: "MAX-REVENUE-WP003",
        completedOutputRefs: [...new Set(outputRefs)], gates: qualificationGates, stages: commercialStages.map((stage, index) =>
          ({ stage, status: index < 2 ? "REFERENCED" : "HELD" })) } };
  }

  // Keep ICV output review in the existing project workflow. This adapter can
  // queue a local governed assignment but cannot start its provider-backed work.
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(item.scope.project))
    return blocked("Use the exact module identifier from the governed project registry.");
  let projectId = op.ref;
  let queued = false;
  if (op.kind === "queue-project") {
    if (!sameScope(run.target.scope, item.scope) || !resolveSpace(item.scope.project))
      return blocked("Queuing an ICV project requires the same registered initiative scope.");
    if (!Object.hasOwn(capabilityTargets, op.ref)) return blocked("No registered project ICV capability for " + op.ref + ".");
    const key = "mii-project:" + await sha256(JSON.stringify([run.targetIdentity.digest, item.id]));
    const existing = await env.DB.prepare("SELECT id FROM orchestration_projects WHERE actor=? AND request_key=? AND module=?")
      .bind(actor.id, key, item.scope.project).first<{ id: string }>();
    if (existing) projectId = existing.id;
    else {
      if (!write) return blocked("Governor must explicitly allow local writes to queue this project.");
      const headers = new Headers(request.headers);
      headers.set("Idempotency-Key", key);
      headers.set("Content-Type", "application/json");
      const body = JSON.stringify({ name: "MII " + item.id.slice(0, 150), module: item.scope.project,
        steps: [{ key: "requirement", name: item.intent.trim().slice(0, 160), capability: op.ref, dependsOn: [] }] });
      const response = await projectsApi(new Request(new URL("/api/projects", request.url), { method: "POST", headers, body }), env, ctx);
      if (!response?.ok) return blocked("Governed project was not queued. Check the registered ICV and the current Governor session.");
      const created = await response.json<{ id: string }>();
      projectId = created.id;
      queued = response.status === 201;
    }
  }
  if (!validProjectRef(projectId)) return blocked("No valid owner-scoped project reference.");
  const project = await reviewedProject(env, actor.id, projectId, item.scope.project);
  if (!project) return blocked("No accessible project matches the actor and module.");
  if (project.status === "completed" && project.reviewId) {
    const outputRefs = JSON.parse(project.outputRefs) as string[];
    if (!project.stepCount || project.stepCount !== outputRefs.length)
      return blocked("Completed project is missing one or more reviewed output receipts.", project.id);
    const rows = await env.DB.prepare(`SELECT result.id, result.payload, s.capability FROM orchestration_steps s
      JOIN orchestration_results result ON result.step_id=s.id WHERE s.project_id=? ORDER BY s.id`)
      .bind(project.id).all<{ id: string; payload: string; capability: string }>();
    if (rows.results.length !== outputRefs.length || rows.results.some(row => !outputRefs.includes(row.id)))
      return blocked("Review lineage changed during inspection.", project.id);
    const artifacts = await Promise.all(rows.results.map(async row => ({
      output: row.id, digest: await sha256(row.payload), capability: row.capability,
      projectId: project.id, reviewId: project.reviewId!,
    })));
    return { artifacts, ...passed("Verified the existing reviewed project outputs and final Governor review. This is not independent WP003 review.",
      project.reviewId, "reused"), outputRefs };
  }
  return { ...blocked("Project is " + project.status + ". Provider execution and final review remain governed by the existing project workflow.", project.id),
    gap: "PARTIALLY_SATISFIED", ...(queued && { disposition: "executed" }),
    execution: { target: executionTarget(item.scope)?.id ?? item.scope.project, adapter: executionContracts[op.kind].adapter,
      phase: project.status === "queued" ? "queued" : project.status === "running" ? "executing" : project.status === "failed" ? "failed" : "blocked" } };
}

export async function snapshotMiiApi(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const actor = await staffIdentity(request, env);
  if (!actor) return json({ error: "Staff sign-in required" }, 401);
  if (actor.role !== "Governor") return json({ error: "Governor permission required" }, 403);
  const lifecycle = new MiiLifecycle(env, actor);
  if (request.method === "GET") {
    const params = new URL(request.url).searchParams;
    const id = params.get("run");
    if (params.has("view")) {
      if (params.get("view") !== "targets" || params.getAll("view").length !== 1 || id !== null)
        return json({ error: "Use view=targets without a run ID" }, 400);
      const available = miiLocal(request, env);
      return json({ targets: executionTargetInventory(available,
        available ? await researchDemonstrationBlocker(env) : null, !!(env.MII_INSTALL && env.MII_MARKETPLACE)) });
    }
    if (id === null) return json({ runs: await lifecycle.history() });
    if (!miiId(id)) return json({ error: "Invalid run identity" }, 400);
    const run = await lifecycle.read(id);
    if (!run) {
      const legacy = await lifecycle.namedReceipt(id);
      return legacy ? json({ legacy }) : json({ error: "Run not found" }, 404);
    }
    const view = snapshotRunView(run, await lifecycle.checkpoints(run));
    const namedReceipt = run.named && await lifecycle.namedReceipt(run.id);
    return json({ run: namedReceipt ? { ...view, status: namedReceipt.status } : await lifecycle.authority(view) });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!miiLocal(request, env)) return json({ error: "Snapshot execution requires isolated loopback development or test" }, 403);
  let input: Record<string, unknown>;
  try { input = await readObject(request, 65_536); }
  catch { return json({ error: "Expected a bounded snapshot request" }, 400); }
  const write = input.allowLocalWrites === true;
  if ("allowLocalWrites" in input && typeof input.allowLocalWrites !== "boolean")
    return json({ error: "Local writes require a boolean opt-in" }, 400);
  const researchConsent = input.allowSportsDemonstration === true;
  if ("allowSportsDemonstration" in input && typeof input.allowSportsDemonstration !== "boolean")
    return json({ error: "MAX-SPORTS demonstration requires a boolean opt-in" }, 400);

  let run: MiiInvocation | null;
  if ("resume" in input) {
    if (Object.keys(input).some(key => !["resume", "allowLocalWrites", "allowSportsDemonstration", "response"].includes(key)) || !miiId(input.resume))
      return json({ error: "Resume requires the original run ID" }, 400);
    run = await lifecycle.read(input.resume);
    if (!run) return json({ error: "Run not found" }, 404);
    if ("response" in input) {
      if (!write || run.named) return json({ error: "Signed response requires a snapshot resume with write consent" }, 400);
      try {
        const current = snapshotRunView(run, await lifecycle.checkpoints(run));
        if (!await lifecycle.authority(current, input.response))
          return json({ error: "Check issuer, signature, scope, prerequisites and current record revision" }, 400);
      } catch { return json({ error: "Authority registry unavailable. Inspect history before retrying.", runId: run.id }, 503); }
    }
  } else {
    if (Object.keys(input).some(key => !["source", "target", "allowLocalWrites", "allowSportsDemonstration"].includes(key)))
      return json({ error: "Expected source and target snapshots" }, 400);
    const key = request.headers.get("Idempotency-Key");
    if (!miiKey(key))
      return json({ error: "A v4 UUID Idempotency-Key is required" }, 400);
    let parsed;
    try { parsed = parseSnapshots(input.source, input.target); }
    catch (error) { return json({ error: error instanceof Error ? error.message : "Invalid snapshots" }, 400); }
    if (parsed.target.requirements.some(item => item.operation.kind === "marketplace-environment") &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceSupplyEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceAuthorityEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceTrustEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceSourceEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceInputEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceRuntimeEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceIndependentEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceRevenueEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceOnboardingEnvironment()) && JSON.stringify(parsed) !== JSON.stringify(marketplaceDeveloperEnvironment()) && JSON.stringify(parsed) !== JSON.stringify(marketplaceAcceptanceEnvironment()) && JSON.stringify(parsed) !== JSON.stringify(marketplacePrivateGateEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceActivationEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceOperationalEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(marketplaceQualificationEnvironment()) &&
        JSON.stringify(parsed) !== JSON.stringify(literarySnapshots()))
      return json({ error: "Use the registered Marketplace environment pair without changes." }, 400);
    const ids = await lifecycle.ids(key);
    const started = await lifecycle.begin(ids.snapshot, ids.named, parsed.source, parsed.target);
    if (started.state === "session-ended") return json({ error: "Staff session ended" }, 401);
    if (started.state === "conflict") return json({ error: "Invocation key already used for different input" }, 409);
    run = started.run;
  }
  const snapshotRun = run;
  if (snapshotRun.named) {
    const response = await runNamedMii(request, env, actor, lifecycle, snapshotRun);
    if (!response.ok) return response;
    const { run: receipt } = await response.json<{ run: { status: "complete" | "partial" | "blocked" } }>();
    return json({ run: { ...snapshotRunView(snapshotRun, await lifecycle.checkpoints(snapshotRun)), status: receipt.status } });
  }
  try {
    await lifecycle.execute(snapshotRun, async (node, prerequisites) => {
      const result = await executeNode(request, env, ctx, actor, snapshotRun, node, prerequisites, write, researchConsent);
      const kind = node.requirement.operation.kind;
      if (kind !== "manual" && !result.execution) result.execution = {
        target: executionTarget(node.requirement.scope)?.id ?? node.requirement.scope.project,
        adapter: executionContracts[kind].adapter,
        phase: result.state === "passed" ? "completed" : result.state,
      };
      return result;
    });
  } catch {
    return json({ error: "Execution stopped before checkpoint. Resume the original run.", runId: snapshotRun.id }, 503);
  }
  const result = snapshotRunView(snapshotRun, await lifecycle.checkpoints(snapshotRun));
  return json({ run: await lifecycle.authority(result) }, result.status === "complete" ? 200 : 202);
}
