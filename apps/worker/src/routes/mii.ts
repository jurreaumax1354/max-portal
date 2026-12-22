import { inspectMarketplace } from "../marketplace-domain";
import { runGeosProof } from "../../../../icvs/geos-proof.js";
import { executionStatus, namedDependencies, namedGraph } from "../../../../icvs/mii-execution.js";
import { academyEvidenceRequests, academyQualification, academyReviewHandling, founderTrace, readiness } from "../../../../icvs/mii-readiness.js";
import { InMemoryOntologyRegistry } from "../../../../max-core/ontology/OntologyRegistry.js";
import { priority, resolveSpace, spaces, targetCommand, type MiiRun, type SpaceResult } from "../../../../icvs/mii.js";
import { applyWorldAction, createProofWorld, gridPhysics } from "../../../../max-core/world/proof.js";
import { economicScenario } from "../../../../portal-os/revenue-activation.js";
import { listRuntimeTargets, readDeclaredIcv, runtimeTarget, type RuntimeTarget } from "../mii-targets.js";
import { staffIdentity, type StaffIdentity } from "../access.js";
import { ContextReasoner } from "../bemax/reasoning/context-reasoner.js";
import { readObject } from "../customer-auth.js";
import { allowsFactoryRegistration, readAcademyFactory } from "../factory-registration.js";
import { gatewayApi } from "../gateway.js";
import { routeEcosystemRequest } from "./ecosystem-routing.js";
import { prepareProofWorld } from "../proof-worlds.js";
import { MiiLifecycle, miiJson as json, miiKey, miiLocal, type MiiInvocation, type NamedPlan } from "../mii-lifecycle.js";
import { snapshotSchema, localSnapshotEnvironment, type SourceSnapshot, type TargetSnapshot } from "../../../../icvs/mii-snapshots.js";
import type { Env } from "../types.js";

const storageChecks: Readonly<Record<string, readonly string[]>> = {
  "PORTAL-OS1": [
    "SELECT actor, request_key, status FROM orchestration_projects LIMIT 0",
    "SELECT project_id, decision FROM orchestration_reviews LIMIT 0",
  ],
  "MAX-SIM": [
    "SELECT id FROM max_sim_runs LIMIT 0",
    "SELECT id, sim_run_id FROM max_sim_nodes LIMIT 0",
  ],
  "MAX-IDENTITY": ["SELECT id, revoked_at FROM staff_sessions LIMIT 0", "SELECT token_hash, customer_id FROM customer_sessions LIMIT 0"],
  "MAX-GOVERNANCE": ["SELECT id, actor FROM access_audit LIMIT 0", "SELECT project_id, decision FROM orchestration_reviews LIMIT 0"],
  "MAX-MEMORY": ["SELECT id, owner_id, type FROM bemax_memory_nodes LIMIT 0"],
  "MAX-MEDIA": ["SELECT project_id FROM orchestration_max_layer LIMIT 0", "SELECT project_id FROM bemax_conversation_projects LIMIT 0"],
  "MAX-GAMES": ["SELECT project_id FROM project_factory_handoffs LIMIT 0"],
  "BEMAX": ["SELECT id FROM bemax_command_proposals LIMIT 0", "SELECT id FROM bemax_command_events LIMIT 0"],
  "MAX-SPORTS": ["SELECT id FROM sports_games LIMIT 0", "SELECT id FROM sports_predictions LIMIT 0"],
  "MAX-CHESS": ["SELECT customer_id FROM chess_reviews LIMIT 0"],
  "MAX-MARKETPLACE": [
    "SELECT release_id, terms FROM marketplace_current_offers LIMIT 0",
    "SELECT customer_id, release_id, accepted_terms, status FROM marketplace_orders LIMIT 0",
    "SELECT customer_id, release_id FROM customer_library LIMIT 0",
    "SELECT customer_id, status FROM marketplace_seller_submissions LIMIT 0",
    "SELECT listing_id, revision FROM marketplace_current_listings LIMIT 0",
  ],
};

export async function verifyMiiSpace(request: Request, env: Env, actor: StaffIdentity, space: SpaceResult["space"]): Promise<SpaceResult["verification"]> {
  const { id } = space;
  if (id === "MAX-CORE") {
    const exercise = () => applyWorldAction(applyWorldAction(
      createProofWorld("mii-fixture", "MII fixture", "Tester"), { type: "move", direction: "east" }),
      { type: "advance" });
    const world = exercise();
    if (world.hour !== 9 || world.player.position.x !== 2 || JSON.stringify(world) !== JSON.stringify(exercise()))
      throw new Error("Unexpected world transition");
    return { outcome: "passed", evidence: "Synthetic MAX-CORE fixture moved east, advanced one hour and reproduced the result." };
  }
  if (id === "MAX-GEOS") {
    const geos = runGeosProof();
    return { outcome: "passed", geos,
      evidence: `Synthetic spatial scenario replayed. Unmet units: ${geos.baselineUnmetUnits} before and ${geos.scenarioUnmetUnits} after adding two fixture units. No real inventory or demand.` };
  }
  if (id === "MAX-PHYSICS") {
    const collision = gridPhysics.tick({ x: 2, y: 3 }, { x: 1, y: 0 }, 1);
    const movement = gridPhysics.tick({ x: 1, y: 1 }, { x: 1, y: 0 }, 1);
    if (collision.position.x !== 2 || collision.velocity.x !== 0 || movement.position.x !== 2) throw new Error("Unexpected grid result");
    return { outcome: "passed", evidence: "Existing MAX-CORE grid physics blocked a synthetic collision and completed a free move." };
  }
  if (id === "MAX-ONTOLOGY") {
    const registry = new InMemoryOntologyRegistry();
    registry.register({ type: "Synthetic parent" });
    registry.register({ type: "Synthetic child", parentType: "Synthetic parent" });
    if (registry.get("Synthetic child")?.parentType !== "Synthetic parent") throw new Error("Expected declared parent");
    return { outcome: "passed", evidence: "Existing MAX-CORE ontology registry retained the synthetic parent reference." };
  }
  if (id === "PORTAL-API-GATEWAY") {
    const route = new URL("/api/modules/max-sport/capabilities", request.url);
    const response = await gatewayApi(new Request(route, { headers: request.headers }), env);
    const result = await response.json<{ id?: string; capabilities?: string[] }>();
    if (!response.ok || result.id !== "max-sports" || !result.capabilities?.includes("simulation"))
      throw new Error("Unexpected gateway capability projection");
    return { outcome: "passed", evidence: "The existing gateway resolved the sports alias and exposed its declared simulation capability without contacting a provider." };
  }
  if (id === "MAX-KNOWLEDGE" || id === "MAX-COMPUTE") {
    const path = id === "MAX-KNOWLEDGE" ? "/api/knowledge/sources" : "/api/runtime/health";
    const response = await gatewayApi(new Request(new URL(path, request.url), { headers: request.headers }), env);
    const result = await response.json<{ items?: unknown[]; hasMore?: boolean; services?: unknown[] }>();
    if (!response.ok || (id === "MAX-KNOWLEDGE"
      ? !Array.isArray(result.items) || typeof result.hasMore !== "boolean"
      : !Array.isArray(result.services) || !result.services.length)) throw new Error("Unexpected gateway observation");
    return { outcome: "passed", evidence: id === "MAX-KNOWLEDGE"
      ? "The existing gateway served its owner-scoped evidence projection; no source contents were copied into the receipt. Indexing and verification remain unbound."
      : "Existing Portal health reported the local store and runtime telemetry interface. This does not demonstrate a running compute provider or worker pool." };
  }
  if (id === "MAX-REASONING") {
    const reasoner = new ContextReasoner({
      chat: async prompt => prompt.includes("mii-reasoning-fixture") ? "Synthetic response" : "",
      summarize: async () => { throw new Error("Unexpected summary"); },
      embed: async () => { throw new Error("Unexpected embedding"); },
    });
    const result = await reasoner.reason("Synthetic observation", [{
      id: "mii-reasoning-fixture", ownerId: "synthetic", type: "evidence", label: "Synthetic observation",
      content: "Synthetic observation for local verification only.", createdAt: "2026-01-01T00:00:00.000Z",
    }]);
    if (result.response !== "Synthetic response" || result.evidence[0]?.id !== "mii-reasoning-fixture")
      throw new Error("Missing reasoning attribution");
    return { outcome: "passed", evidence: "The existing BEEMAX context path attributed a synthetic evidence item using an in-memory provider stub. No inference provider was contacted." };
  }
  if (id === "MAX-FINANCE") {
    const source = { ref: "mii-finance-fixture", observedAt: 1 };
    const sample = { offering: "synthetic", source, tam: 10, sam: 5, som: 1, capacity: 1, priceMinor: 100,
      variableCostMinor: 30, intermediateCostMinor: 10, fixedOperatingCostMinor: 5, fixedIntermediateCostMinor: 0, capitalMinor: 0 };
    const result = economicScenario({ id: "synthetic", horizon: "near", currency: "USD", assumption: source, confidence: "low",
      lines: [{ ...sample, buyer: "external", allocation: "test-external" }, { ...sample, buyer: "inter-max", allocation: "test-internal" }] });
    if (result.projectedExternalOperatingBalance !== 65 || result.excludedInternalAllocations !== 1 || result.actualRevenue !== null)
      throw new Error("Unexpected synthetic reconciliation");
    return { outcome: "passed", evidence: "Existing WP003 accounting kept a synthetic internal transfer outside projected external sales and reported no actual revenue." };
  }
  if (id === "REPORT-GENERATION") {
    const response = await routeEcosystemRequest(new Request(new URL("/api/route-request", request.url), {
      method: "POST", body: JSON.stringify({ message: "Prepare a sports scouting report" }),
    }), actor);
    const { data } = await response.json<{ data?: {
      routing: { workflow: string; target_icv: string[] }; response: { status: string; execution_path: string[] };
    } }>();
    if (!response.ok || data?.routing?.workflow !== "report-generation"
      || data.routing.target_icv.map(value => value.toUpperCase()).join(",") !== space.dependencies.join(",")
      || data.response.status !== "proposed" || data.response.execution_path.length)
      throw new Error("Unexpected report route or execution");
    return { outcome: "passed", evidence: "The existing classifier proposed the ordered report ICV sequence with an empty execution path. No workflow was started." };
  }
  if (id === "MAX-INSTITUTE") {
    const division = await env.DB.prepare("SELECT 1 FROM divisions WHERE id=?").bind("max-institute").first();
    return division
      ? { outcome: "passed", evidence: "The current Portal database contains the Institute division linked to its governing Portal interface." }
      : { outcome: "blocked", boundary: "registration", evidence: "The Institute division is absent from the current Portal database." };
  }
  if (env.MARKETPLACE_DOMAIN && ["MAX-IDENTITY", "MAX-CHESS", "MAX-MARKETPLACE"].includes(id)) {
    if (id === "MAX-IDENTITY") await env.DB.prepare(storageChecks[id][0]).all();
    return await inspectMarketplace(env)
      ? { outcome: "passed", evidence: "Private marketplace.control.v1: independent session, chess and commerce schemas verified." }
      : { outcome: "blocked", boundary: "registration", evidence: "Require installed customer schema and authenticated Marketplace control binding." };
  }
  const checks = storageChecks[id];
  if (!checks) return { outcome: "blocked", boundary: "registration", evidence: "No authorised execution adapter is registered for this target." };
  for (const sql of checks) await env.DB.prepare(sql).all();
  return { outcome: "passed", evidence: `${checks.length} read-only schema checks passed on the bound Portal database; provider and production operation are unverified.` };
}

export async function miiApi(request: Request, env: Env): Promise<Response> {
  const actor = await staffIdentity(request, env);
  if (!actor) return json({ error: "Staff sign-in required" }, 401);
  if (actor.role !== "Governor") return json({ error: "Governor permission required" }, 403);
  const lifecycle = new MiiLifecycle(env, actor);
  if (request.method === "GET") {
    const recent = await lifecycle.recentNamed();
    const { targets, unavailable, truncated } = await listRuntimeTargets(env, actor.id);
    const academyFactory = { ...await readAcademyFactory(env.DB), registrationAvailable: allowsFactoryRegistration(request, env) };
    return json({ spaces, runtime: { targets, unavailable, truncated }, priority,
      trace: founderTrace, academyQualification, academyFactory, academyEvidenceRequests, academyReviewHandling,
      recent });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const key = request.headers.get("Idempotency-Key");
  if (!miiKey(key))
    return json({ error: "A v4 UUID Idempotency-Key is required" }, 400);
  let input: Record<string, unknown>;
  try { input = await readObject(request, 512); }
  catch { return json({ error: "Expected a MAX SPACE command" }, 400); }
  if (Object.keys(input).length !== 1 || typeof input.command !== "string" || input.command.length > 160)
    return json({ error: "Expected only a MAX SPACE command" }, 400);
  const name = targetCommand(input.command);
  const ecosystem = name.toUpperCase() === "ECOSYSTEM";
  const local = miiLocal(request, env);
  if (ecosystem && !local) return json({ error: "Ecosystem execution requires isolated loopback development or test" }, 403);
  const declared = ecosystem ? undefined : resolveSpace(input.command);
  let registered: RuntimeTarget | null = null;
  if (!ecosystem && !declared) {
    try { registered = await runtimeTarget(env, name, actor.id); }
    catch { return json({ error: "The requested registry is unavailable. Retry when its schema is available." }, 503); }
  }
  const target = declared ?? registered?.space;
  if (!ecosystem && !target) return json({ error: "Unknown or inaccessible MAX target. Use a registered identity." }, 404);
  const targetId = ecosystem ? "ECOSYSTEM" : target!.id;
  const ids = await lifecycle.ids(key);
  const previous = await lifecycle.namedReceipt(ids.named);
  if (previous) return previous.target === targetId ? json({ run: previous, replayed: true })
    : json({ error: "Command reference already used for another space" }, 409);
  const pending = await lifecycle.read(ids.named);
  if (pending) return pending.named?.target === targetId ? runNamedMii(request, env, actor, lifecycle, pending)
    : json({ error: "Command reference already used for another space" }, 409);
  if (await lifecycle.read(ids.snapshot)) return json({ error: "Invocation key already used by a snapshot run" }, 409);

  const runtime = ecosystem ? await listRuntimeTargets(env, actor.id) : null;
  const registrations = runtime?.registrations ?? (registered ? [registered] : []);
  const roots = ecosystem
    ? [...spaces.filter(space => space.id === "MAX-CHESS" || space.id === "MAX-MARKETPLACE"),
      ...spaces.filter(space => space.id !== "MAX-CHESS" && space.id !== "MAX-MARKETPLACE"),
      ...registrations.map(entry => entry.space)]
    : [target!];
  const plan: NamedPlan = { target: targetId, roots: roots.map(space => space.id),
    spaces: [...namedGraph(roots).values()], registrations: registrations.map(entry => ({ id: entry.space.id, verification: entry.verification })),
    ...(runtime && { runtime: { unavailable: runtime.unavailable, truncated: runtime.truncated } }) };
  // Named commands select a frozen pair of snapshots from the existing
  // declarations and scoped registrations. Declarations are not observations.
  const scope = { environment: local ? localSnapshotEnvironment : "portal-os1", project: targetId };
  const provenance = { ref: "icvs/mii.ts", issuer: "portal-os1", status: "observed" as const };
  const pair = { schema: snapshotSchema, version: "named-v1", scope, provenance } as const;
  const source: SourceSnapshot = {
    ...pair, id: ids.named + ":source", kind: "source", facts: plan.spaces.flatMap(space =>
      space.baseline.sources.map((ref, index) => ({
        id: space.id + ":" + index, scope: { ...scope, project: space.id }, requirement: space.id,
        category: "implementation", state: "unknown", detail: space.baseline.summary,
        provenance: { ...provenance, ref, status: "unverified" },
      }))),
  };
  const requested: TargetSnapshot = {
    ...pair, id: ids.named + ":target", kind: "target", requirements: plan.spaces.map(space => ({
      id: space.id, scope: { ...scope, project: space.id }, category: "operational",
      intent: space.future?.summary ?? "Inspect the declared target and its current operating boundary.",
      authority: { ...provenance, ref: space.future?.source ?? provenance.ref },
      dependsOn: namedDependencies(space), priority: 0,
      operation: { kind: targetId === "MAX-VIRTUAL" && space.id === "MAX-VIRTUAL" ? "private-proof" : "registered-check", ref: space.id },
      acceptance: targetId === "MAX-VIRTUAL" && space.id === "MAX-VIRTUAL" ? "private-proof-exists" : "registered-check-passes",
    })),
  };
  const started = await lifecycle.begin(ids.named, ids.snapshot, source, requested, plan);
  if (started.state !== "opened") {
    if (started.state === "session-ended") return json({ error: "Staff session ended" }, 401);
    const concurrent = await lifecycle.read(ids.named);
    return concurrent?.named?.target === targetId ? runNamedMii(request, env, actor, lifecycle, concurrent)
      : json({ error: "Command reference already used for another input" }, 409);
  }
  return runNamedMii(request, env, actor, lifecycle, started.run);
}

/** A named command is an input and receipt adapter, not a separate engine. */
export async function runNamedMii(request: Request, env: Env, actor: StaffIdentity, lifecycle: MiiLifecycle, input: MiiInvocation) {
  const named = input.named!;
  const previous = await lifecycle.namedReceipt(input.id);
  if (previous) return json({ run: previous, replayed: true });
  const local = miiLocal(request, env) && input.target.scope.environment === localSnapshotEnvironment;
  if (named.target === "ECOSYSTEM" && !local) return json({ error: "Ecosystem execution requires isolated loopback development or test" }, 403);
  const byId = new Map(named.spaces.map(space => [space.id, space]));
  const registrations = new Map(named.registrations.map(entry => [entry.id, entry.verification]));
  try {
    const result = await lifecycle.execute(input, async (node, parents) => {
      const space = byId.get(node.requirement.id)!;
      let verification: SpaceResult["verification"];
      if (space.id === "MAX-VIRTUAL") {
        if (named.target === "ECOSYSTEM") {
          const existing = await lifecycle.existingNamedProof();
          verification = existing
            ? { outcome: "passed", evidence: "Verified the existing owner-scoped proof world without creating another.", worldId: existing.id }
            : { outcome: "blocked", boundary: "authorization", evidence: "No existing proof world for this Governor. Creation remains scoped to an explicit MAX-VIRTUAL command." };
        } else if (named.target === "MAX-VIRTUAL" && local && parents.every(parent => parent.state === "passed")) {
          const worldId = await ensureMiiProof(env, actor, input.id, "MAX-VIRTUAL proof");
          verification = worldId
            ? { outcome: "passed", evidence: "Created a private fictional world in the World lab.", worldId }
            : { outcome: "blocked", boundary: "runtime", evidence: "World limit reached or staff session ended." };
        } else {
          verification = { outcome: "blocked", boundary: named.target === "MAX-VIRTUAL" && local ? "runtime" : "authorization",
            evidence: "World creation requires an isolated development or test environment and passing prerequisite checks." };
        }
      } else verification = registrations.get(space.id) ??
        (space.kind === "icv" ? await readDeclaredIcv(env, space.id, actor.id) : await verifyMiiSpace(request, env, actor, space));
      const passed = verification.outcome === "passed";
      const outstanding = space.delta.some(item => !(space.kind === "icv" && item.category === "missing-registration"));
      return { requirementId: space.id, observedAt: new Date().toISOString(), evidence: verification.evidence, verification,
        state: passed ? "passed" : verification.outcome,
        gap: passed ? (outstanding ? "PARTIALLY_SATISFIED" : "SATISFIED") : verification.outcome === "failed" ? "UNVERIFIED" : "BLOCKED",
        disposition: passed ? verification.worldId ? "executed" : "reused" : "waiting", ref: verification.worldId };
    });
    const observations = new Map<string, SpaceResult>([...result.completed].map(([id, checkpoint]) => {
      const space = byId.get(id)!;
      const verification = checkpoint.verification ?? { outcome: "failed" as const, boundary: "runtime" as const, evidence: checkpoint.evidence };
      return [id, { verification, space: space.kind === "icv" && verification.outcome === "passed"
        ? { ...space, delta: space.delta.filter(item => item.category !== "missing-registration") } : space }];
    }));
    const dependencies = new Map(input.target.requirements.map(req => [req.id, req.dependsOn]));
    function project(root: string) {
      const ids = new Set<string>();
      function visit(id: string) {
        if (ids.has(id)) return;
        for (const parent of dependencies.get(id) ?? []) visit(parent);
        ids.add(id);
      }
      visit(root);
      return [...ids].map(id => observations.get(id)!);
    }
    const results = named.runtime ? [...observations.values()] : project(named.target);
    const run: MiiRun = { id: input.id, target: named.target, observedAt: input.observedAt, results, priority,
      ...executionStatus(results), ...(named.runtime && { execution: {
        batches: result.batches, widestBatch: result.widestBatch, unavailableRegistries: named.runtime.unavailable,
        truncatedRegistries: named.runtime.truncated, targets: named.roots.map(root => {
          const scope = project(root);
          return { id: root, ...executionStatus(scope), force: readiness(observations.get(root)!, scope) };
        }),
      } }) };
    const persisted = await lifecycle.completeNamed(run);
    return persisted.run ? json(persisted, persisted.replayed ? 200 : 201)
      : json({ error: "Staff session ended before the receipt was saved", runId: input.id }, 503);
  } catch {
    return json({ error: "Execution stopped before checkpoint. Resume the original run.", runId: input.id }, 503);
  }
}

// Both entry adapters use the same idempotent owner-scoped World Lab operation.
export async function ensureMiiProof(env: Env, actor: StaffIdentity, key: string, name: string, create = true) {
  const read = () => env.DB.prepare("SELECT id FROM proof_worlds WHERE owner_id=? AND request_key=?")
    .bind(actor.id, key).first<{ id: string }>();
  const existing = await read();
  if (existing || !create) return existing?.id;
  await prepareProofWorld(env, crypto.randomUUID(), actor.id, key, name, "Explorer", actor.sessionId ?? null).run();
  return (await read())?.id;
}
