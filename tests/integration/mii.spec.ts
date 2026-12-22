import { SELF, applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import worker from "../../apps/worker/src/index";
import marketplace from "../../apps/worker/src/marketplace-worker";
import type { Env } from "../../apps/worker/src/types";
import type { MiiRun } from "../../icvs/mii";
import type { academyEvidenceRequests, academyReviewHandling } from "../../icvs/mii-readiness";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[]; TEST_RUNTIME_SEED: string };
const governor = "synthetic-test-token";
const other = "synthetic-second-governor-token";

beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
});

const command = (name: string, key: string = crypto.randomUUID(), token = governor, origin = "https://staff.test") =>
  new Request(origin + "/api/mii", { method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Idempotency-Key": key, "Content-Type": "application/json" },
    body: JSON.stringify({ command: name }),
  });

it("executes the synthetic MAX-GEOS slice while retaining the unresolved operational baseline", async () => {
  const key = crypto.randomUUID();
  const response = await SELF.fetch(command("MAX-GEOS BANG", key));
  expect(response.status).toBe(201);
  const { run } = await response.json<{ run: MiiRun }>();
  expect(run).toMatchObject({
    target: "MAX-GEOS", status: "partial",
    priority: { authority: "MAX-REVENUE-WP003", lastVerifiedCommercialGates: 0 },
  });
  expect(run.results.map(item => item.space.id)).toEqual(["MAX-CORE", "PORTAL-OS1", "MAX-SIM", "MAX-GEOS"]);
  expect(run.results.at(-1)).toMatchObject({
    space: { future: { source: "docs/architecture/MAX_GEOS.md" }, delta: [{ dependency: "architecture" }, { dependency: "contract" }, { dependency: "evidence" }] },
    verification: { outcome: "passed", geos: { basis: "synthetic", pointsInArea: 2,
      baselineUnmetUnits: 3, scenarioUnmetUnits: 1, replayVerified: true } },
  });
  const retry = await SELF.fetch(command("geospatial intelligence", key));
  expect(await retry.json()).toEqual({ run, replayed: true });
  expect(await bindings.DB.prepare("SELECT count(*) AS n FROM orchestration_projects").first("n")).toBe(0);
  expect((await SELF.fetch(command("MAX-UNDECLARED"))).status).toBe(404);
});

it("runs registered dependencies once and replays an alias without creating another receipt", async () => {
  const key = crypto.randomUUID();
  const first = await SELF.fetch(command("simulation", key));
  expect(first.status).toBe(201);
  const { run } = await first.json<{ run: MiiRun }>();
  expect(run.status).toBe("partial");
  expect(run.results.map(item => [item.space.id, item.verification.outcome])).toEqual([
    ["MAX-CORE", "passed"], ["PORTAL-OS1", "passed"], ["MAX-SIM", "passed"],
  ]);
  const repeat = await SELF.fetch(command("MAX-SIM", key));
  expect(await repeat.json()).toEqual({ run, replayed: true });
  expect((await SELF.fetch(command("MAX-MARKETPLACE", key))).status).toBe(409);
  const market = await (await SELF.fetch(command("MAX-MARKETPLACE"))).json<{run: MiiRun}>();
  expect(market.run.results.map(item => item.space.id)).toEqual(["PORTAL-OS1", "MAX-CHESS", "MAX-MARKETPLACE"]);
  expect(market.run.results.every(item => item.verification.outcome === "passed")).toBe(true);
  expect(market.run.priority.lastVerifiedCommercialGates).toBe(0);
});

it("exercises the existing owner-scoped world lifecycle and prevents a duplicate world", async () => {
  const config = { ...bindings, ENV: "test", ENVIRONMENT: "test" };
  async function send(request: Request) {
    const ctx = createExecutionContext();
    const result = await worker.fetch(request, config, ctx);
    await waitOnExecutionContext(ctx);
    return result;
  }
  const key = crypto.randomUUID();
  const request = () => command("MAX-VIRTUAL BANG", key, governor, "http://localhost");
  const replies = await Promise.all([send(request()), send(request())]);
  expect(replies.map(reply => reply.status).sort()).toEqual([200, 201]);
  const { run } = await replies[0]!.json<{run:MiiRun}>();
  const { worldId } = run.results.at(-1)!.verification;
  expect(worldId).toMatch(/^[a-f0-9-]{36}$/);
  const read = (token: string) => send(new Request("http://localhost/api/proof-worlds/" + worldId,
    { headers: { Authorization: `Bearer ${token}` } }));
  expect((await read(governor)).status).toBe(200);
  expect((await read(other)).status).toBe(404);
  expect(await bindings.DB.prepare("SELECT count(*) AS n FROM proof_worlds").first("n")).toBe(1);
  const hosted = await (await SELF.fetch(command("MAX-VIRTUAL BANG"))).json<{run:MiiRun}>();
  expect(hosted.run.results.at(-1)?.verification).toMatchObject({ outcome: "blocked", boundary: "authorization" });
  expect(await bindings.DB.prepare("SELECT count(*) AS n FROM proof_worlds").first("n")).toBe(1);
});

it("keeps MII and its receipt history inside the requesting Governor's Portal scope", async () => {
  expect((await SELF.fetch(command("MAX-SIM", undefined, ""))).status).toBe(401);
  expect((await SELF.fetch(command("MAX-SIM", undefined, "synthetic-operator-token"))).status).toBe(403);
  expect((await SELF.fetch(command("MAX-SIM", "invalid"))).status).toBe(400);
  const customerSurface = command("MAX-SIM");
  customerSurface.headers.set("Origin", "https://staff.test");
  expect((await marketplace.fetch(customerSurface, {
    ...bindings, ALLOWED_ORIGINS: "https://staff.test",
  })).status).toBe(404);
  const history = (token: string) => SELF.fetch("https://staff.test/api/mii", { headers: { Authorization: `Bearer ${token}` } });
  expect((await history("synthetic-operator-token")).status).toBe(403);
  const recent = (await (await history(governor)).json<{recent:MiiRun[]}>()).recent;
  expect(recent.some(run => run.target === "MAX-GEOS")).toBe(true);
  expect((await (await history(other)).json<{recent:MiiRun[]}>()).recent).toEqual([]);
});

it("shows the approved Academy designation to Governors without crediting any commercial gate", async () => {
  const url = "https://staff.test/api/mii";
  const get = (token = "") => SELF.fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  expect((await get()).status).toBe(401);
  expect((await get("synthetic-operator-token")).status).toBe(403);
  const customer = await marketplace.fetch(new Request(url, {
    headers: { Origin: "https://staff.test", Authorization: `Bearer ${governor}` },
  }), { ...bindings, ALLOWED_ORIGINS: "https://staff.test" });
  expect(customer.status).toBe(404);

  const result = await get(governor);
  expect(result.headers.get("Cache-Control")).toMatch(/\bno-store\b/);
  const state = await result.json<{
    academyQualification: unknown;
    academyEvidenceRequests: typeof academyEvidenceRequests;
    academyReviewHandling: typeof academyReviewHandling;
    priority: { lastVerifiedCommercialGates: number; gates: string[] };
  }>();
  expect(state.academyQualification).toMatchObject({
    candidateId: "max-academy-endgame-study",
    designation: { accountableOwner: "MAX Founder", releaseAuthority: "MAX Founder", legalOwnershipVerified: false,
      authority: expect.stringContaining("MAX-REVENUE-WP003-CONTINUATION-04") },
    provenance: { lessonCommit: "d58e5d9e2bba5353543cfa973115b31d0554a14f", replayedSolutions: { mate: 4, stalemate: 1 } },
    status: "HELD",
  });
  expect(state.priority.lastVerifiedCommercialGates).toBe(0);
  expect(state.academyEvidenceRequests.map(item => item.gate)).toEqual(state.priority.gates);
  expect(state.academyEvidenceRequests).toHaveLength(9);
  expect(state.academyReviewHandling.destination).toContain("no destination is approved");
  for (const item of state.academyEvidenceRequests) {
    expect(item.reviewerDelegation).toBeNull();
    expect(item.custodian && item.reviewer && item.access && item.sources.length).toBeTruthy();
    expect(item.progress).toEqual({
      originalRecordId: null, access: "not-established", evidenceReviewed: false,
      reviewerAppointed: false, reviewCompleted: false, gateVerified: false,
    });
    expect(item.reviewScope).toMatchObject({
      candidateId: "max-academy-endgame-study", gate: item.gate, originalRecord: expect.any(String),
      minimumDisclosure: expect.any(String), independentOf: expect.any(String), verify: expect.any(String),
    });
  }
  expect(new Set(state.academyEvidenceRequests.map(item => item.reviewScope.minimumDisclosure)).size).toBe(9);
  expect(state.academyEvidenceRequests[0]).toMatchObject({ gate: "Ownership", status: "AUTHORITY_REQUIRED" });

  const key = crypto.randomUUID();
  const candidate = await SELF.fetch(command("max-academy-endgame-study BANG", key));
  expect(candidate.status).toBe(201);
  const { run } = await candidate.json<{ run: MiiRun }>();
  expect(run).toMatchObject({ target: "MAX-CHESS", priority: { lastVerifiedCommercialGates: 0 } });
  const alias = await SELF.fetch(command("endgame-study", key));
  expect(await alias.json()).toEqual({ run, replayed: true });
  for (const table of ["marketplace_releases", "marketplace_orders", "marketplace_listing_events"]) {
    expect(await bindings.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first("n")).toBe(0);
  }
});

it("uses BANG on a substantially implemented target and accepts catalog modules beyond the original index", async () => {
  const first = await (await SELF.fetch(command("MAX-CORE BANG"))).json<{ run: MiiRun }>();
  expect(first.run).toMatchObject({ target: "MAX-CORE", status: "partial",
    results: [{ verification: { outcome: "passed", evidence: expect.stringContaining("reproduced the result") } }] });
  const math = await (await SELF.fetch(command("max-math bang"))).json<{ run: MiiRun }>();
  expect(math.run).toMatchObject({ target: "MAX-MATH", status: "blocked",
    results: [{ space: { future: { source: "services/api-gateway/src/modules/catalog.ts" } },
      verification: { boundary: "registration" } }] });
  expect((await SELF.fetch(command("MAX-MATH BANG BANG"))).status).toBe(404);
});

it("continues independent checks through a missing shared registration and preserves service lineage", async () => {
  const { run } = await (await SELF.fetch(command("max-sport BANG"))).json<{ run: MiiRun }>();
  expect(run.target).toBe("MAX-SPORTS");
  expect(run.status).toBe("partial");
  expect(run.results.filter(result => result.space.id === "PORTAL-OS1")).toHaveLength(1);
  expect(run.results.find(result => result.space.id === "BEMAX")?.verification.outcome).toBe("passed");
  const assistantTarget = await (await SELF.fetch(command("BEEMAX BANG"))).json<{ run: MiiRun }>();
  expect(assistantTarget.run.target).toBe("BEMAX");
  expect(run.results.find(result => result.space.id === "MAX-DATA")).toMatchObject({
    space: { baseline: { summary: expect.stringContaining("no target registration") } },
    verification: { outcome: "blocked" },
  });
  expect(run.results.at(-1)?.verification.outcome).toBe("passed");
  const service = await (await SELF.fetch(command("MAX-SPORTS:analytics BANG"))).json<{ run: MiiRun }>();
  expect(service.run.results.at(-1)).toMatchObject({ space: { kind: "service", dependencies: ["MAX-SPORTS"] } });
  expect(service.run.results.find(result => result.space.id === "MAX-SPORTS")?.verification.outcome).toBe("passed");
});

it("reconciles runtime registrations without taking over project or workflow authorisation", async () => {
  const now = "2026-12-20T00:00:00.000Z";
  await bindings.DB.batch([
    bindings.DB.prepare(`INSERT INTO orchestration_projects
      (id,name,module,status,actor,correlation_id,request_key,request_hash,created_at,updated_at)
      VALUES('mii-project','Fixture project','max-sim','queued','governor','corr','fixture-key','hash',?,?)`).bind(now, now),
    bindings.DB.prepare(`INSERT INTO workflows
      (workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload)
      VALUES('mii-flow','Fixture workflow','max-sim','draft',0,'corr','governor',?,?,'governor',1,'{}')`).bind(now, now),
    bindings.DB.prepare(`INSERT INTO icv_registry(id,name,role,domain,status,created_at,updated_at,updated_by)
      VALUES('research-icv','Research ICV','research','global','inactive',?,?,'governor')`).bind(now, now),
  ]);
  const read = async (name: string) => (await SELF.fetch(command(name + " BANG"))).json<{ run: MiiRun }>();
  const project = await read("PROJECT:mii-project");
  expect(project.run.results.at(-1)).toMatchObject({ space: { kind: "project", label: "Fixture project",
    delta: [{ dependency: "approval" }] }, verification: { outcome: "passed", evidence: expect.stringContaining("queued") } });
  const workflow = await read("WORKFLOW:mii-flow");
  expect(workflow.run.results.at(-1)).toMatchObject({ space: { kind: "workflow" } });
  const icv = await read("research-icv");
  expect(icv.run.results.at(-1)?.verification.evidence).toContain("inactive");
  expect((await read("CAPABILITY:research")).run.results.at(-1)?.space.kind).toBe("capability");
  expect((await read("DIVISION:max-games")).run.results.at(-1)?.space.kind).toBe("wing");
  const template = await read("report-generation");
  expect(template.run.results.find(item => item.space.id === "RESEARCH-ICV")?.verification.outcome).toBe("passed");
  expect(template.run.results.find(item => item.space.id === "ANALYSIS-ICV")?.verification.boundary).toBe("registration");
  expect(template.run.results.at(-1)?.verification).toMatchObject({
    outcome: "passed", evidence: expect.stringContaining("empty execution path"),
  });
  expect((await SELF.fetch(command("PROJECT:mii-project BANG", undefined, other))).status).toBe(404);
  expect((await SELF.fetch(command("WORKFLOW:mii-flow BANG", undefined, other))).status).toBe(404);
  const state = await (await SELF.fetch("https://staff.test/api/mii", { headers: { Authorization: `Bearer ${other}` } })).json<{ runtime: { targets: { id: string }[] } }>();
  expect(state.runtime.targets.map(item => item.id)).not.toContain("PROJECT:mii-project");
  expect(state.runtime.targets.map(item => item.id)).not.toContain("WORKFLOW:mii-flow");
  expect(await bindings.DB.prepare("SELECT status FROM orchestration_projects WHERE id='mii-project'").first("status")).toBe("queued");
  expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id='mii-flow'").first("status")).toBe("draft");
});

it("reconciles a newly available registration on the next run without rewriting the earlier receipt", async () => {
  const key = crypto.randomUUID();
  const first = await (await SELF.fetch(command("PLANNING-ICV BANG", key))).json<{ run: MiiRun }>();
  expect(first.run).toMatchObject({ status: "blocked", results: [{ verification: { boundary: "registration" } }] });
  const register = await SELF.fetch("https://staff.test/api/registry/icvs", {
    method: "POST", headers: { Authorization: `Bearer ${governor}`, "Content-Type": "application/json" },
    body: JSON.stringify({ id: "planning-icv", name: "Planning ICV fixture", role: "planning", domain: "global" }),
  });
  expect(register.status).toBe(201);
  const replay = await (await SELF.fetch(command("planning-icv", key))).json<{ run: MiiRun; replayed: boolean }>();
  expect(replay).toEqual({ run: first.run, replayed: true });
  const fresh = await (await SELF.fetch(command("PLANNING-ICV BANG"))).json<{ run: MiiRun }>();
  expect(fresh.run).toMatchObject({ status: "partial", results: [{ verification: { outcome: "passed" } }] });
  expect(fresh.run.id).not.toBe(first.run.id);
  expect(first.run.results[0]?.space.delta.some(item => item.category === "missing-registration")).toBe(true);
  expect(fresh.run.results[0]?.space.delta.some(item => item.category === "missing-registration")).toBe(false);
  expect(fresh.run.results[0]?.space.delta.some(item => item.dependency === "contract")).toBe(true);
});

it("sweeps the ecosystem locally, reuses owned proof and leaves activation controls intact", async () => {
  const config = { ...bindings, ENV: "test", ENVIRONMENT: "test" };
  async function send(request: Request) {
    const ctx = createExecutionContext();
    const result = await worker.fetch(request, config, ctx);
    await waitOnExecutionContext(ctx);
    return result;
  }
  const key = crypto.randomUUID();
  const sweep = (token = governor, requestKey = key) => command("ECOSYSTEM BANG", requestKey, token, "http://localhost");

  expect((await SELF.fetch(command("ECOSYSTEM BANG"))).status).toBe(403);
  expect((await send(sweep("synthetic-operator-token"))).status).toBe(403);
  const worlds = await bindings.DB.prepare("SELECT id FROM proof_worlds").all<{ id: string }>();
  expect(worlds.results).toHaveLength(1);

  const response = await send(sweep());
  expect(response.status).toBe(201);
  const { run } = await response.json<{ run: MiiRun }>();
  expect(run).toMatchObject({ target: "ECOSYSTEM", status: "partial",
    priority: { lastVerifiedCommercialGates: 0 },
    execution: { widestBatch: 4, truncatedRegistries: [], unavailableRegistries: [] } });
  const targets = run.execution!.targets;
  expect(targets.length).toBeGreaterThanOrEqual(47);
  expect(new Set(run.results.map(result => result.space.id)).size).toBe(run.results.length);
  expect(run.results.filter(item => item.verification.outcome === "failed")).toEqual([]);
  expect(targets.some(item => item.status === "blocked")).toBe(true);
  expect(targets.some(item => item.status === "partial")).toBe(true);
  expect(targets.every(item => item.force.unverified.includes("legal") && item.force.unverified.includes("commercial"))).toBe(true);
  const profile = new Map(targets.map(item => [item.id, item]));
  for (const id of ["MAX-COMPUTE", "MAX-KNOWLEDGE", "MAX-REASONING", "MAX-FINANCE", "REPORT-GENERATION"]) {
    expect(profile.get(id), id).toMatchObject({ status: "partial", force: { technical: "passed",
      evidence: { scope: "local-technical" }, unverified: expect.arrayContaining(["legal", "regulatory", "commercial"]) } });
  }
  expect(profile.get("MAX-GEOS")?.force.blockers.some(blocker => blocker.category === "authorised-dataset")).toBe(true);
  expect(profile.get("MAX-SPORTS")?.force.blockers.some(blocker => blocker.category === "shared-dependency" &&
    blocker.requirement.startsWith("MAX-DATA:"))).toBe(true);
  expect(profile.get("EXECUTIVE-ICV")?.force.blockers.some(blocker => blocker.category === "missing-registration")).toBe(true);
  const state = await (await send(new Request("http://localhost/api/mii", {
    headers: { Authorization: `Bearer ${governor}` },
  }))).json<{ trace: { source: string; verification: string }[]; academyEvidenceRequests: { gate: string; reviewer: string }[] }>();
  expect(state.trace.some(item => item.source.includes("Directive 004") && item.verification.includes("academy-qualification"))).toBe(true);
  expect(state.academyEvidenceRequests).toHaveLength(9);
  expect(state.academyEvidenceRequests.every(item => item.reviewer)).toBe(true);
  const checks = new Map(run.results.map(result => [result.space.id, result.verification]));
  for (const id of ["MAX-PHYSICS", "MAX-ONTOLOGY", "MAX-IDENTITY", "MAX-GOVERNANCE", "MAX-MEMORY", "MAX-INSTITUTE", "PORTAL-API-GATEWAY", "MAX-MARKETPLACE"]) {
    expect(checks.get(id)?.outcome, id).toBe("passed");
  }
  expect(checks.get("MAX-VIRTUAL")).toMatchObject({ outcome: "passed", worldId: worlds.results[0]!.id });
  expect(checks.get("MAX-GEOS")?.geos?.basis).toBe("synthetic");
  expect(await (await send(sweep())).json()).toEqual({ run, replayed: true });

  const otherRun = (await (await send(sweep(other))).json<{ run: MiiRun }>()).run;
  expect(otherRun.results.find(item => item.space.id === "MAX-VIRTUAL")?.verification)
    .toMatchObject({ outcome: "blocked", boundary: "authorization" });
  expect(otherRun.results.some(item => item.space.id === "PROJECT:mii-project" || item.space.id === "WORKFLOW:mii-flow")).toBe(false);
  expect((await bindings.DB.prepare("SELECT id FROM proof_worlds").all()).results).toEqual(worlds.results);
  expect(await bindings.DB.prepare("SELECT status FROM orchestration_projects WHERE id='mii-project'").first("status")).toBe("queued");
  expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id='mii-flow'").first("status")).toBe("draft");
});

it("reports a limited registry without blocking exact commands outside the sweep page", async () => {
  const now = "2026-12-20T00:00:00.000Z";
  await bindings.DB.batch(Array.from({ length: 13 }, (_, index) => {
    const id = "sweep-page-" + String(index).padStart(2, "0");
    return bindings.DB.prepare(`INSERT INTO orchestration_projects
      (id,name,module,status,actor,correlation_id,request_key,request_hash,created_at,updated_at)
      VALUES(?,?,'max-sim','queued','governor',?,?,'synthetic-hash',?,?)`).bind(id, id, id, id, now, now);
  }));
  const ctx = createExecutionContext();
  const result = await worker.fetch(command("ECOSYSTEM BANG", undefined, governor, "http://localhost"),
    { ...bindings, ENV: "test", ENVIRONMENT: "test" }, ctx);
  await waitOnExecutionContext(ctx);
  expect(result.status).toBe(201);
  const { run } = await result.json<{ run: MiiRun }>();
  expect(run.execution?.truncatedRegistries).toContain("PROJECT");
  expect(run.execution?.targets.filter(target => target.id.startsWith("PROJECT:"))).toHaveLength(12);
  expect(run.execution?.targets.some(target => target.id === "PROJECT:sweep-page-12")).toBe(false);
  expect((await SELF.fetch(command("PROJECT:sweep-page-12 BANG"))).status).toBe(201);
});

it("reconciles the repository runtime seed as registration evidence without running its assigned workflow", async () => {
  const read = async (name: string) => (await (await SELF.fetch(command(name))).json<{ run: MiiRun }>()).run;
  const stageIds = ["RESEARCH-ICV", "ANALYSIS-ICV", "WRITER-ICV", "REVIEW-ICV"];
  const before = await read("REPORT-GENERATION BANG");
  const absent = before.results.filter(item => stageIds.includes(item.space.id) && item.verification.outcome === "blocked");
  expect(absent.map(item => item.space.id)).toEqual(["ANALYSIS-ICV", "WRITER-ICV", "REVIEW-ICV"]);
  const workflows = await bindings.DB.prepare("SELECT workflow_id, status FROM workflows ORDER BY workflow_id").all();
  await bindings.DB.exec(bindings.TEST_RUNTIME_SEED);
  const after = await read("REPORT-GENERATION BANG");
  expect(after.status).toBe("partial");
  for (const stage of stageIds) {
    const evidence = after.results.find(item => item.space.id === stage)!;
    expect(evidence.verification).toMatchObject({ outcome: "passed", evidence: expect.stringContaining("inactive") });
    expect(evidence.space.delta.some(item => item.category === "missing-registration")).toBe(false);
    expect(evidence.space.delta.some(item => item.dependency === "contract")).toBe(true);
  }
  expect(after.results.at(-1)?.space.delta.some(item => item.dependency === "approval")).toBe(true);
  expect((await bindings.DB.prepare("SELECT workflow_id, status FROM workflows ORDER BY workflow_id").all()).results)
    .toEqual(workflows.results);
});
