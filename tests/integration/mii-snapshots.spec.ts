import { literarySnapshots, literaryCandidate } from "../../apps/worker/src/literary-candidate";
import { factoryAuthorized } from "../../apps/worker/src/factory-authority";
import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it, vi } from "vitest";
import worker from "../../apps/worker/src/index";
import marketplace from "../../apps/worker/src/marketplace-worker";
import type { Env } from "../../apps/worker/src/types";
import type { Requirement, SnapshotRunView } from "../../icvs/mii-snapshots";
import { academyFactoryRegistration } from "../../icvs/mii-readiness";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const localBindings = { ...bindings, ENV: "test", ENVIRONMENT: "test" };
const now = new Date().toISOString();
const governor = "synthetic-test-token";
const scope = { environment: "portal-os1-local", project: "MAX-VIRTUAL" };
const provenance = { ref: "fixture:directive", issuer: "fixture-governor", status: "observed" };
const source = { schema: "mii.snapshot.v1", kind: "source", id: "fixture-source", version: "baseline-v1", scope, provenance, facts: [] };
const target = { schema: source.schema, scope, provenance, kind: "target", id: "fixture-target", version: "future-v2", requirements: [] as Requirement[] };
const node = (id: string, operation: Requirement["operation"], acceptance: string, dependsOn: string[] = [],
  operationScope = scope): Requirement => ({
  id, scope: operationScope, category: "functional", intent: "Synthetic work for " + id,
  authority: { ...provenance, status: "observed" }, dependsOn, priority: 50, operation, acceptance,
});
const endpoint = "/api/mii/snapshots";
const call = async (path: string, body?: unknown, options: { env?: Env; token?: string; key?: string; origin?: string } = {}) => {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request((options.origin ?? "http://localhost") + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: "Bearer " + (options.token ?? governor), "Content-Type": "application/json",
      "Idempotency-Key": options.key ?? crypto.randomUUID() },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), options.env ?? localBindings, ctx);
  await waitOnExecutionContext(ctx);
  return response;
};
const read = async (r: Response) => (await r.json<{ run: SnapshotRunView }>()).run;
const core = () => node("core", { kind: "registered-check", ref: "MAX-CORE" }, "registered-check-passes",
  [], { ...scope, project: "MAX-CORE" });
const proof = () => node("build", { kind: "private-proof", ref: "demo-world" }, "private-proof-exists", ["core"]);

beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await bindings.DB.prepare(`INSERT INTO icv_registry(id,name,role,domain,status,supervisor,updated_by,created_at,updated_at)
    VALUES('analysis-icv','Synthetic analysis','analysis','global','inactive','governor','governor',?,?)`).bind(now, now).run();
  await bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id='analysis-icv'").run();
});

it("validates input and isolates hosted, anonymous, operator and customer interfaces", async () => {
  const invalid = { source, target: { ...target, requirements: [
    node("a", { kind: "manual", ref: "fixture" }, "independent-approval", ["b"]),
    node("b", { kind: "manual", ref: "fixture" }, "independent-approval", ["a"]),
  ] } };
  const invalidResponse = await call(endpoint, invalid);
  expect(invalidResponse.status).toBe(400);
  expect(await invalidResponse.json()).toMatchObject({ error: expect.stringContaining("cyclic") });
  expect((await call(endpoint, invalid, { token: "" })).status).toBe(401);
  expect((await call(endpoint, invalid, { token: "synthetic-operator-token" })).status).toBe(403);
  expect((await call(endpoint, invalid, { origin: "https://staff.test" })).status).toBe(403);
  const context = createExecutionContext();
  const publicResponse = await marketplace.fetch(new Request("http://localhost" + endpoint, {
    headers: { Authorization: "Bearer " + governor },
  }), bindings, context);
  expect(publicResponse.status).toBe(404);
  await waitOnExecutionContext(context);
});

it("reuses local capabilities, holds independent boundaries and executes one authorised DAG", async () => {
  const demand = { ...node("release", { kind: "manual", ref: "founder-decision" }, "signed-release", ["build"]),
    authorization: "Explicit Founder release" };
  const foreign = node("external", { kind: "private-proof", ref: "demo-world" }, "private-proof-exists", [],
    { environment: "other-tenant", project: "MAX-VIRTUAL" });
  const claim = { ...core(), provenance, scope: core().scope, requirement: "core", category: "implementation",
    state: "implemented", detail: "Supplied technical claim" };
  const { id, scope: factScope, requirement, category, state, detail, provenance: basis } = claim;
  const payload = { source: { ...source, facts: [{ id, scope: factScope, requirement, category, state, detail, provenance: basis },
    { id: "wrong-project", scope, requirement, category, state, detail, provenance: basis }] },
  target: { ...target, requirements: [proof(), core(), demand, foreign] }, allowLocalWrites: true };
  const key = crypto.randomUUID();
  const response = await call(endpoint, payload, { key });
  expect(response.status).toBe(202);
  const run = await read(response);
  expect(run.source).toMatchObject({ id: source.id, version: source.version, digest: expect.stringMatching(/^[0-9a-f]{64}$/) });
  expect(run.target).toMatchObject({ id: target.id, version: target.version });
  expect(run.target.digest).not.toBe(run.source.digest);
  const byId = new Map(run.graph.map(entry => [entry.requirement.id, entry]));
  expect(byId.get("core")).toMatchObject({ gap: "UNVERIFIED", claims: ["core"], result: { disposition: "reused", gap: "SATISFIED" } });
  expect(byId.get("build")).toMatchObject({ gap: "MISSING", result: { state: "passed", disposition: "executed" } });
  expect(byId.get("release")?.result?.evidence).toContain("Explicit Founder release");
  expect(byId.get("external")?.result?.evidence).toContain("other-tenant");
  const persisted = await bindings.DB.prepare("SELECT name FROM sqlite_schema WHERE name='proof_worlds'").first();
  expect(persisted).not.toBeNull();
  const worldId = byId.get("build")!.result!.ref;
  expect(await bindings.DB.prepare("SELECT id FROM proof_worlds WHERE id=?").bind(worldId).first()).toEqual({ id: worldId });
  expect((await call(endpoint + "?run=" + run.id, undefined, { token: "synthetic-second-governor-token" })).status).toBe(404);
  expect((await call(endpoint, { ...payload, target: { ...payload.target, version: "conflict" } }, { key })).status).toBe(409);
  expect((await read(await call(endpoint, payload, { key }))).id).toBe(run.id);
});

it("recovers after a committed proof loses its checkpoint without creating a duplicate", async () => {
  const noWrites = await read(await call(endpoint, { source, target: { ...target, requirements: [core(), proof()] } }));
  expect(noWrites.graph.find(entry => entry.requirement.id === "build")?.result?.evidence).toContain("explicitly allow local writes");
  await bindings.DB.prepare(`CREATE TRIGGER mii_test_interrupt BEFORE INSERT ON access_audit
    WHEN NEW.action LIKE 'mii.snapshots.v1.step:%' AND json_extract(NEW.resource,'$.requirementId')='build'
    BEGIN SELECT RAISE(ABORT,'synthetic interrupted checkpoint'); END`).run();
  try {
    expect((await call(endpoint, { resume: noWrites.id, allowLocalWrites: true })).status).toBe(503);
  } finally {
    await bindings.DB.prepare("DROP TRIGGER mii_test_interrupt").run();
  }
  const count = await bindings.DB.prepare("SELECT COUNT(*) AS total FROM proof_worlds").first();
  const response = await call(endpoint, { resume: noWrites.id });
  expect(response.status).toBe(200);
  const run = await read(response);
  expect(run.id).toBe(noWrites.id);
  expect(run.graph.find(entry => entry.requirement.id === "build")?.result).toMatchObject({ state: "passed", disposition: "reused" });
  expect(await bindings.DB.prepare("SELECT COUNT(*) AS total FROM proof_worlds").first()).toEqual(count);
});

it("queues a governed ICV project once and stages distinct reviewed software and research outputs", async () => {
  const testScope = { ...scope, project: "max-games" };
  const execute = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    return Response.json({ ...body, summary: "Synthetic reviewed output", payload: { fixture: true } });
  });
  const runtime = { ...localBindings, PROJECT_ICV_EXECUTOR: { fetch: execute } as unknown as Fetcher };
  const requirements = [
    node("develop", { kind: "queue-project", ref: "analysis" }, "governed-project-reviewed", [], testScope),
    node("software", { kind: "commercial-intake", ref: "fixture-software", outputKind: "software" }, "wp003-nine-gates", ["develop"], testScope),
    node("research", { kind: "commercial-intake", ref: "fixture-research", outputKind: "research" }, "wp003-nine-gates", ["develop"], testScope),
  ];
  const payload = { source: { ...source, scope: testScope }, target: { ...target, scope: testScope, requirements }, allowLocalWrites: true };
  const first = await read(await call(endpoint, payload, { env: runtime }));
  const project = first.graph.find(entry => entry.requirement.id === "develop")!.result!.ref!;
  expect(first.graph.find(entry => entry.requirement.id === "develop")?.result).toMatchObject({ disposition: "executed", state: "blocked" });
  expect(first.graph.find(entry => entry.requirement.id === "software")?.result?.evidence).toContain("Prerequisites");
  expect(execute).not.toHaveBeenCalled();
  const second = await read(await call(endpoint, { resume: first.id, allowLocalWrites: true }, { env: runtime }));
  expect(second.graph.find(entry => entry.requirement.id === "develop")!.result!.ref).toBe(project);
  // Independently authorise and review the synthetic project through its existing API.
  const prior = await (await call("/api/projects/" + project, undefined, { env: runtime })).json<{ steps: { id: string }[] }>();
  expect((await call("/api/projects/" + project + "/start", {}, { env: runtime })).status).toBe(202);
  expect(execute).toHaveBeenCalledTimes(1);
  expect((await call("/api/projects/" + project + "/steps/" + prior.steps[0]!.id + "/review", {
    decision: "approved", reason: "Synthetic step verified",
  }, { env: runtime })).status).toBe(200);
  expect((await call("/api/projects/" + project + "/review", {
    decision: "approved", reason: "Synthetic project verified",
  }, { env: runtime })).status).toBe(200);
  const final = await read(await call(endpoint, { resume: first.id }, { env: runtime }));
  expect(final.id).toBe(first.id);
  const entries = final.graph.flatMap(entry => entry.result?.commercial ? [entry.result.commercial] : []);
  expect(entries.map(entry => entry.outputKind).sort()).toEqual(["research", "software"]);
  expect(entries.every(entry => entry.gates.length === 9 && entry.stages.length === 10 &&
    entry.completedOutputRefs.length === 1 &&
    entry.stages.find(stage => stage.stage === "QUALIFICATION")?.status === "HELD")).toBe(true);
  expect(execute).toHaveBeenCalledTimes(1);
  expect(await bindings.DB.prepare("SELECT 1 FROM products WHERE id=?").bind(academyFactoryRegistration.productId).first()).toBeNull();
  expect(await bindings.DB.prepare("SELECT count(*) AS total FROM marketplace_releases").first("total")).toBe(0);
});

const sports = (id = "sports", dependencies = ["core"]) => node(id,
  { kind: "research-demonstration", ref: "sports-research-demonstration" }, "research-demonstration-result",
  dependencies, { ...scope, project: "MAX-SPORTS" });
async function registerResearchFixture() {
  await bindings.DB.prepare(`INSERT OR IGNORE INTO icv_registry(id,name,role,domain,status,supervisor,updated_by,created_at,updated_at)
    VALUES('research-icv','Fixture research','research','global','inactive','governor','governor',?,?)`).bind(now, now).run();
  await bindings.DB.prepare("UPDATE icv_registry SET status='active' WHERE id='research-icv'").run();
}

it("discovers actual target contracts without treating a catalogue entry as an executor", async () => {
  const path = endpoint + "?view=targets";
  expect((await call(path, undefined, { token: "synthetic-operator-token" })).status).toBe(403);
  const list = async (options = {}) => (await (await call(path, undefined, options)).json<{
    targets: { id: string; access: string; operations: { kind: string; availability: string; blocker?: string }[] }[];
  }>()).targets;
  const initial = await list();
  expect(initial.find(item => item.id === "MAX-CORE")).toMatchObject({ access: "local-governor",
    operations: [expect.objectContaining({ kind: "registered-check", availability: "available" })] });
  expect(initial.find(item => item.id === "MAX-SPORTS")?.operations).toContainEqual(expect.objectContaining({
    kind: "research-demonstration", availability: "blocked", blocker: expect.stringContaining("active research ICV"),
  }));
  expect(initial.some(item => item.id === "MAX-MUSIC")).toBe(false);
  expect((await list({ origin: "https://staff.test" })).find(item => item.id === "MAX-CORE")?.access).toBe("not-established");
  await registerResearchFixture();
  expect((await list()).find(item => item.id === "MAX-SPORTS")?.operations).toContainEqual(expect.objectContaining({
    kind: "research-demonstration", availability: "available",
  }));
});

it("runs governed MAX-SPORTS demonstration under separate consent and records a real result before unlocking another space", async () => {
  await registerResearchFixture();
  const provider = vi.fn(async () => { throw new Error("The demo must not call external research"); });
  const runtime = { ...localBindings, RESEARCH_SOURCE: { fetch: provider } as unknown as Fetcher };
  const callOptions = { env: runtime };
  const institute = node("institute", { kind: "registered-check", ref: "MAX-INSTITUTE" }, "registered-check-passes",
    ["sports"], { ...scope, project: "MAX-INSTITUTE" });
  const foreign = { ...sports("foreign", []), scope: { environment: "foreign-test", project: "MAX-SPORTS" } };
  const requirements = [proof(), institute, sports(), foreign, core()];
  const payload = { source, target: { ...target, requirements }, allowLocalWrites: true };
  const withoutConsent = await read(await call(endpoint, payload, callOptions));
  const status = (run: SnapshotRunView, id: string) => run.graph.find(n => n.requirement.id === id)!.result!;
  expect(status(withoutConsent, "sports").evidence).toContain("consent");
  expect(status(withoutConsent, "institute").evidence).toContain("Prerequisites");
  expect(status(withoutConsent, "build").execution?.phase).toBe("completed");
  expect(status(withoutConsent, "foreign").evidence).toContain("foreign-test");
  const issued = await read(await call(endpoint, { resume: withoutConsent.id, allowLocalWrites: true, allowSportsDemonstration: true }, callOptions));
  expect(issued.id).toBe(withoutConsent.id);
  expect(status(issued, "sports").execution?.workflowId).toBeTruthy();
  if (status(issued, "sports").execution?.phase !== "completed") {
    expect(status(issued, "sports").state).toBe("blocked");
    expect(status(issued, "institute").state).toBe("blocked");
  }
  const final = await read(await call(endpoint, { resume: issued.id }, callOptions));
  expect(status(final, "sports")).toMatchObject({
    state: "passed", execution: { target: "MAX-SPORTS", phase: "completed", executionId: expect.any(String) },
    ref: expect.any(String),
  });
  expect(status(final, "institute").state).toBe("passed");
  expect(status(final, "foreign").execution?.phase).toBe("blocked");
  const resultId = status(final, "sports").ref!;
  expect(await bindings.DB.prepare("SELECT origin FROM workflow_results WHERE result_id=?").bind(resultId).first()).toEqual({ origin: "demonstration" });
  const before = await bindings.DB.prepare("SELECT count(*) AS count FROM research_orchestration_jobs").first();
  const replay = await read(await call(endpoint, { resume: issued.id, allowLocalWrites: true, allowSportsDemonstration: true }, callOptions));
  expect(status(replay, "sports").ref).toBe(resultId);
  expect(await bindings.DB.prepare("SELECT count(*) AS count FROM research_orchestration_jobs").first()).toEqual(before);
  expect(provider).not.toHaveBeenCalled();
});

it("blocks real research mode and isolates a failed governed workflow from independent tasks", async () => {
  await registerResearchFixture();
  const requirement = sports();
  const dependent = node("after-sports", { kind: "registered-check", ref: "MAX-GAMES" }, "registered-check-passes",
    ["sports"], { ...scope, project: "MAX-GAMES" });
  const payload = { source, target: { ...target, requirements: [core(), requirement, dependent] },
    allowLocalWrites: true, allowSportsDemonstration: true };
  const noResearch = await read(await call(endpoint, payload, { env: { ...localBindings, RESEARCH_EXECUTION_MODE: "research" } }));
  expect(noResearch.graph.find(row => row.requirement.id === "sports")?.result?.evidence).toContain("not in demonstration");
  expect(noResearch.graph.find(row => row.requirement.id === "sports")?.result?.execution?.workflowId).toBeUndefined();
  await bindings.DB.prepare(`CREATE TRIGGER fail_test_demo BEFORE INSERT ON workflow_results WHEN NEW.origin='demonstration'
    BEGIN SELECT RAISE(ABORT,'test demonstration failure'); END`).run();
  try {
    const failed = await read(await call(endpoint, payload));
    const final = await read(await call(endpoint, { resume: failed.id }));
    expect(final.graph.find(row => row.requirement.id === "sports")?.result?.execution?.phase).toBe("failed");
    expect(final.graph.find(row => row.requirement.id === "core")?.result?.state).toBe("passed");
    expect(final.graph.find(row => row.requirement.id === "after-sports")?.result?.state).toBe("blocked");
  } finally {
    await bindings.DB.prepare("DROP TRIGGER fail_test_demo").run();
  }
});

it("uses one owner-scoped history, graph, and invocation key namespace for both entry points", async () => {
  const namedKey = crypto.randomUUID();
  const command = await call("/api/mii", { command: "MAX-GEOS BANG" }, { key: namedKey });
  expect(command.status).toBe(201);
  const named = await command.json<{ run: { id: string; status: string } }>();
  const snapshotInput = { source, target: { ...target, requirements: [core()] } };
  expect((await call(endpoint, snapshotInput, { key: namedKey })).status).toBe(409);
  const otherKey = crypto.randomUUID();
  const snapshot = await read(await call(endpoint, snapshotInput, { key: otherKey }));
  expect((await call("/api/mii", { command: "MAX-GEOS" }, { key: otherKey })).status).toBe(409);
  const history = await (await call(endpoint)).json<{ runs: { id: string; mode: string }[] }>();
  expect(history.runs.filter(row => row.id === named.run.id || row.id === snapshot.id)).toEqual([
    expect.objectContaining({ id: snapshot.id, mode: "snapshots" }),
    expect.objectContaining({ id: named.run.id, mode: "named" }),
  ]);
  const view = await read(await call(endpoint + "?run=" + encodeURIComponent(named.run.id)));
  expect(view).toMatchObject({ id: named.run.id, status: named.run.status, source: { version: "named-v1" }, target: { version: "named-v1" } });
  expect(view.graph.find(row => row.requirement.id === "MAX-GEOS")?.result).toMatchObject({
    state: "passed", gap: "PARTIALLY_SATISFIED",
  });
  expect((await call(endpoint + "?run=" + encodeURIComponent(named.run.id), undefined,
    { token: "synthetic-second-governor-token" })).status).toBe(404);
  expect((await call("/api/mii", { command: "geospatial intelligence" }, { key: namedKey })).status).toBe(200);
});

it("preserves archived receipts without inventing a pair of snapshots", async () => {
  const key = crypto.randomUUID();
  const { sha256 } = await import("../../apps/worker/src/access");
  const id = "mii:" + await sha256(JSON.stringify(["governor", key]));
  const receipt = { id, target: "MAX-GEOS", observedAt: now, status: "partial", results: [], priority: {} };
  await bindings.DB.prepare("INSERT INTO access_audit(id,actor,action,resource,status) VALUES(?,'governor','mii.execution.v1',?,201)")
    .bind(id, JSON.stringify(receipt)).run();
  const history = await (await call(endpoint)).json<{ runs: { id: string; mode: string }[] }>();
  expect(history.runs).toContainEqual(expect.objectContaining({ id, mode: "historical-named" }));
  expect(await (await call(endpoint + "?run=" + encodeURIComponent(id))).json()).toEqual({ legacy: receipt });
  const replay = await call("/api/mii", { command: "MAX-GEOS" }, { key });
  expect(await replay.json()).toEqual({ run: receipt, replayed: true });
  expect((await call(endpoint, { source, target: { ...target, requirements: [core()] } }, { key })).status).toBe(409);
});

it("recovers an interrupted named transformation through the snapshot resume endpoint without duplicating its proof", async () => {
  const key = crypto.randomUUID();
  await bindings.DB.prepare(`CREATE TRIGGER mii_named_test_interrupt BEFORE INSERT ON access_audit
    WHEN NEW.action LIKE 'mii.snapshots.v1.step:mii:%' AND json_extract(NEW.resource,'$.requirementId')='MAX-VIRTUAL'
    BEGIN SELECT RAISE(ABORT,'synthetic interrupted named checkpoint'); END`).run();
  let id: string;
  try {
    const stopped = await call("/api/mii", { command: "MAX-VIRTUAL" }, { key });
    expect(stopped.status).toBe(503);
    id = (await stopped.json<{ runId: string }>()).runId;
  } finally {
    await bindings.DB.prepare("DROP TRIGGER mii_named_test_interrupt").run();
  }
  const before = await bindings.DB.prepare("SELECT id FROM proof_worlds WHERE request_key=?").bind(id).first<{ id: string }>();
  expect(before?.id).toBeTruthy();
  const response = await call(endpoint, { resume: id });
  expect(response.status).toBe(200);
  const run = await read(response);
  expect(run.id).toBe(id);
  expect(run.graph.find(row => row.requirement.id === "MAX-VIRTUAL")?.result).toMatchObject({ state: "passed", ref: before!.id });
  expect(await bindings.DB.prepare("SELECT count(*) AS total FROM proof_worlds WHERE request_key=?").bind(id).first()).toEqual({ total: 1 });
});

it("holds conflicting observations, retains provenance and keeps independent verification running", async () => {
  const fact = { id: "a", requirement: "build", scope, category: "component", provenance, state: "implemented", detail: "Synthetic claim" };
  const run = await read(await call(endpoint, {
    source: { ...source, facts: [fact, { ...fact, id: "b", state: "missing" },
      { ...fact, id: "c", provenance: { ...provenance, status: "declared" } }] },
    target: { ...target, requirements: [proof(), core()] }, allowLocalWrites: true,
  }));
  expect(run.graph.find(n => n.requirement.id === "build")).toMatchObject({
    action: "resolve-conflict", conflict: true, claims: ["a", "b", "c"],
    result: { state: "blocked", gap: "NONCONFORMING", disposition: "waiting" },
  });
  expect(run.graph.find(n => n.requirement.id === "core")?.result?.state).toBe("passed");
});

it("deduplicates terminal proofs when simultaneous snapshot requests share an invocation", async () => {
  const key = crypto.randomUUID();
  const input = { source, target: { ...target, requirements: [core()] } };
  const [a, b] = await Promise.all([call(endpoint, input, { key }).then(read), call(endpoint, input, { key }).then(read)]);
  expect(a.id).toBe(b.id);
  expect(a.status).toBe("complete");
  expect(b.status).toBe("complete");
  expect(await bindings.DB.prepare("SELECT count(*) n FROM access_audit WHERE action=? AND status=200")
    .bind("mii.snapshots.v1.step:" + a.id).first("n")).toBe(1);
});

it("links reviewed Games, Media, Sports and Academy outputs to separate private intakes without crossing scopes", async () => {
  const runtime = { ...localBindings, PROJECT_ICV_EXECUTOR: { fetch: async (_url: string, init: RequestInit) =>
    Response.json({ ...JSON.parse(init.body as string), summary: "Synthetic output", payload: { fixture: true } }) } as unknown as Fetcher };
  const requirements: Requirement[] = [];
  for (const module of ["max-games", "max-media", "max-sports", "max-academy"]) {
    const created = await call("/api/projects", { name: "Synthetic " + module, module,
      steps: [{ key: "analysis", name: "Analyse", capability: "analysis", dependsOn: [] }] }, { env: runtime });
    expect(created.status).toBe(201);
    const project = await created.json<{ id: string; steps: { id: string }[] }>();
    const path = "/api/projects/" + project.id;
    expect((await call(path + "/start", {}, { env: runtime })).status).toBe(202);
    for (const suffix of ["/steps/" + project.steps[0]!.id + "/review", "/review"])
      expect((await call(path + suffix, { decision: "approved", reason: "Synthetic verification" }, { env: runtime })).status).toBe(200);
    const origin = { ...scope, project: module };
    requirements.push(node(module, { kind: "reviewed-project", ref: project.id }, "governed-project-reviewed", [], origin),
      node(module + "-intake", { kind: "commercial-intake", ref: "fixture-" + module, outputKind: "digital" },
        "wp003-nine-gates", [module], origin));
  }
  requirements.push(node("wrong-origin", { kind: "commercial-intake", ref: "fixture-wrong", outputKind: "digital" },
    "wp003-nine-gates", ["max-games"], { ...scope, project: "max-media" }));
  const initiative = { ...scope, project: "MAX-MARKETPLACE" };
  const run = await read(await call(endpoint, { source: { ...source, scope: initiative },
    target: { ...target, scope: initiative, requirements } }, { env: runtime }));
  const results = new Map(run.graph.map(entry => [entry.requirement.id, entry.result!]));
  for (const module of ["max-games", "max-media", "max-sports", "max-academy"]) {
    const intake = results.get(module + "-intake")!;
    expect(intake.commercial?.completedOutputRefs).toEqual(results.get(module)?.outputRefs);
    expect(intake.commercial?.gates).toHaveLength(9);
    expect(intake.state).toBe("blocked");
  }
  expect(results.get("max-games")?.outputRefs).not.toEqual(results.get("max-media")?.outputRefs);
  expect(results.get("wrong-origin")?.commercial).toBeUndefined();
  expect(results.get("wrong-origin")?.state).toBe("blocked");
  for (const origin of ["max-games", "max-media", "max-sports", "max-academy"]) {
    const { output, digest } = results.get(origin)!.artifacts![0]!;
    requirements.find(row => row.id === origin + "-intake")!.operation.supply = {
      version: "v1", output, digest, territory: "local", usage: "demo", channel: "private", delivery: "memory",
      from: 1, until: 4102444800000, evidence: [{ gate: "owner", output, digest, producer: "fixture",
        status: "synthetic", expires: 4102444800000 }],
    };
  }
  const submit = () => call(endpoint, { source: { ...source, scope: initiative },
    target: { ...target, scope: initiative, requirements } }, { env: runtime });
  const accepted = await read(await submit());
  for (const module of ["max-games", "max-media", "max-sports", "max-academy"]) {
    const { result } = accepted.graph.find(entry => entry.requirement.id === module + "-intake")!;
    expect(result?.intake).toMatchObject({ origin: { project: module }, qualification: "HELD", release: "NOT_GRANTED" });
    expect(result?.intake?.gates.find(g => g.gate === "owner")?.evidence).toBe("synthetic");
    expect(result?.intake?.artifacts[0]).not.toHaveProperty("payload");
  }
  expect(accepted.acquisition?.map(packet => packet.origin).sort()).toEqual(["max-academy", "max-games", "max-media", "max-sports"]);
  expect(new Set(accepted.acquisition?.map(packet => packet.scope)).size).toBe(4);
  expect(accepted.acquisition?.every(packet => packet.gates.length === 9 && !packet.history.length)).toBe(true);
  const games = requirements[1]!.operation.supply!;
  games.evidence = requirements[3]!.operation.supply!.evidence;
  const rejected = await read(await submit());
  expect(rejected.graph.find(n => n.requirement.id === "max-games-intake")?.result?.intake).toBeUndefined();
  expect(rejected.graph.find(n => n.requirement.id === "max-media-intake")?.result?.intake).toBeDefined();
  Object.assign(games.evidence[0]!, { status: "VERIFIED" });
  expect((await submit()).status).toBe(400);
});

it("registers the private book exactly once without a source, price, release or Factory permission", async () => {
  const env = { ...localBindings, MARKETPLACE_DOMAIN: "isolated-test" as const };
  const body = { ...literarySnapshots(), allowLocalWrites: true };
  const product = literaryCandidate.productId;
  expect((await call(endpoint, body, { env, token: "synthetic-operator-token" })).status).toBe(403);
  const altered = structuredClone(body);
  altered.target.requirements[0]!.intent = "Publish instead";
  expect((await call(endpoint, altered, { env })).status).toBe(400);
  const first = await read(await call(endpoint, { ...body, allowLocalWrites: false }, { env }));
  expect(await env.DB.prepare("SELECT id FROM products WHERE id=?").bind(product).first()).toBeNull();
  const resumed = await read(await call(endpoint, { resume: first.id, allowLocalWrites: true }, { env }));
  expect(resumed.status).toBe("partial");
  expect(resumed.graph.find(n => n.requirement.id === "book")?.result?.disposition).toBe("executed");
  const repeated = await read(await call(endpoint, body, { env }));
  expect(repeated.graph.find(n => n.requirement.id === "book")?.result?.disposition).toBe("reused");
  expect(await factoryAuthorized(env, product)).toBe(false);
  expect(await env.DB.prepare("SELECT stage,status,division_id FROM products WHERE id=?").bind(product).first())
    .toEqual({ stage: "Idea", status: "Paused", division_id: "max-media" });
  const records = await env.DB.prepare("SELECT details FROM security_audit WHERE resource=? AND event_type='factory_candidate_registered'")
    .bind(product).all<{ details: string }>();
  expect(records.results).toHaveLength(1);
  const record = JSON.parse(records.results[0]!.details);
  expect(record).toMatchObject({ source: { sha256: null, assetRef: null }, visibility: "PRIVATE",
    priceMinor: null, currency: null, publication: "UNPUBLISHED", releaseAuthorised: false });
  expect(record.qualification.gates).toHaveLength(9);
  expect(record.qualification.gates.every((g: { disposition: string }) => g.disposition === "MISSING")).toBe(true);
  expect(await env.DB.prepare("SELECT id FROM marketplace_releases WHERE product_id=?").bind(product).first()).toBeNull();
  const publicResponse = await marketplace.fetch(new Request("https://portal.test/api/products/" + product), localBindings);
  expect(publicResponse.status).toBe(404);
  expect(await publicResponse.text()).not.toContain(literaryCandidate.title);
  await env.DB.prepare("UPDATE products SET name='Changed' WHERE id=?").bind(product).run();
  const conflicting = await read(await call(endpoint, body, { env }));
  expect(conflicting.graph.find(n => n.requirement.id === "book")?.result?.state).toBe("blocked");
  expect(await env.DB.prepare("SELECT name FROM products WHERE id=?").bind(product).first("name")).toBe("Changed");
});
