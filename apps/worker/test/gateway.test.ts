import { runtimeList, runtimeSummary, provenanceList } from "../../pages/src/api/runtime-readiness";
import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { sha256 } from "../src/access";
import worker from "../src/index";
import type { Env } from "../src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const origin = "http://localhost:5173";
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
});

async function request(path: string, options: RequestInit = {}, overrides: Partial<Env> = {}) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(
    new Request(`https://portal.example${path}`, options),
    { ...bindings, ...overrides },
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

describe("BEEMAX gateway boundary", () => {
  it("keeps staff authentication, governor write permission and exact-origin checks", async () => {
    expect((await request("/api/domains")).status).toBe(401);
    const role = JSON.stringify([{ id: "operator", role: "Operator", tokenSha256: await sha256("test-operator") }]);
    const denied = await request("/api/icvs/worker/start", {
      method: "POST", headers: { Origin: origin, Authorization: "Bearer test-operator" },
    }, { STAFF_CREDENTIALS: role });
    expect(denied.status).toBe(403);
    expect(denied.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    const badOrigin = await request("/api/domains", {
      headers: { Origin: "https://untrusted.example", Authorization: "Bearer synthetic-test-token" },
    });
    expect(badOrigin.status).toBe(403);
  });

  it("creates and verifies a scheduled match through the protected gateway", async () => {
    const path = "/api/sports/games";
    const body = JSON.stringify({ league: "NFL", homeTeam: "Jets", awayTeam: "Bills" });
    expect((await request(path, { method: "POST", body })).status).toBe(401);
    const operator = { STAFF_CREDENTIALS: JSON.stringify([
      { id: "sports-operator", role: "Operator", tokenSha256: await sha256("sports-operator-test") },
    ]) };
    expect((await request(path, {
      method: "POST", body, headers: { Authorization: "Bearer sports-operator-test", Origin: origin },
    }, operator)).status).toBe(403);
    const headers = { Authorization: "Bearer synthetic-test-token", Origin: origin };
    expect((await request(path, { method: "POST", headers, body: "{}" })).status).toBe(400);
    const response = await request(path, { method: "POST", headers, body });
    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const result = await response.json() as { game: { id: string } };
    expect(result).toMatchObject({
      game: { league: "NFL", homeTeam: "Jets", awayTeam: "Bills", status: "SCHEDULED", score: { home: 0, away: 0 } },
      provenance: [{ source: "SportsICV", entityId: result.game.id, type: "SPORTS.GAME_CREATED", dependencies: [] }],
      verification: { valid: true, divergence: 0 }, storage: "REQUEST_ONLY",
    });
  });

  it("reads actual division data and returns 404 for unknown domains", async () => {
    const headers = { Authorization: "Bearer synthetic-test-token", Origin: origin };
    const list = await request("/api/domains", { headers });
    expect(list.status).toBe(200);
    expect(list.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    expect(await list.json()).toEqual(expect.arrayContaining([expect.objectContaining({ id: "max-games", name: "MAX Games" })]));
    const detail = await request("/api/domains/MAX-GAMES", { headers });
    expect(await detail.json()).toMatchObject({ id: "max-games", name: "MAX Games" });
    expect((await request("/api/domains/nonexistent", { headers })).status).toBe(404);
    expect((await request("/api/domains", { method: "DELETE", headers })).status).toBe(405);
  });

  it("protects the module catalog and returns declared modules without claiming live health", async () => {
    expect((await request("/api/modules")).status).toBe(401);
    expect((await request("/api/modules/max-sports/capabilities")).status).toBe(401);
    const headers = { Authorization: "Bearer synthetic-test-token" };
    const list = await request("/api/modules", { headers });
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "MAX-SIM", availability: "READ_ONLY" }),
      expect.objectContaining({ id: "MAX-PHYSICS", availability: "PLANNED" }),
    ]));
    expect(await (await request("/api/modules/max-sim", { headers })).json()).toMatchObject({ id: "MAX-SIM" });
    expect(await (await request("/api/modules/max-sport/capabilities", { headers })).json()).toMatchObject({ id: "max-sports", availability: "PLANNED" });
    expect((await request("/api/modules/missing", { headers })).status).toBe(404);
    expect((await request("/api/modules", { method: "POST", headers })).status).toBe(405);
  });

  it("scopes knowledge search and sources to the signed-in owner", async () => {
    const credentials = JSON.stringify([
      { id: "knowledge-a", role: "Operator", tokenSha256: await sha256("knowledge-a-token") },
      { id: "knowledge-b", role: "Operator", tokenSha256: await sha256("knowledge-b-token") },
    ]);
    for (const owner of ["knowledge-a", "knowledge-b"]) {
      await bindings.DB.prepare("INSERT INTO bemax_memory_nodes (id,owner_id,type,label,content,created_at,metadata) VALUES (?,?,?,?,?,?,?)")
        .bind(`source-${owner}`, owner, "evidence", `shared ${owner}`, `private ${owner}`, "2026-01-01", "{}").run();
    }
    const headers = { Authorization: "Bearer knowledge-a-token" };
    const overrides = { STAFF_CREDENTIALS: credentials };
    expect((await request("/api/knowledge/sources")).status).toBe(401);
    const sources = await request("/api/knowledge/sources", { headers }, overrides);
    expect(sources.headers.get("Cache-Control")).toBe("no-store");
    expect(await sources.json()).toMatchObject({ items: [{ id: "source-knowledge-a" }], hasMore: false });
    const search = await request("/api/knowledge/search?q=shared", { headers }, overrides);
    expect(await search.json()).toMatchObject([{ id: "source-knowledge-a" }]);
    expect((await request("/api/knowledge/search", { headers }, overrides)).status).toBe(400);
    expect((await request("/api/knowledge/index", { method: "POST", headers: { Authorization: "Bearer synthetic-test-token" } })).status).toBe(503);
    expect((await request("/api/knowledge/verify", { method: "POST", headers: { Authorization: "Bearer synthetic-test-token" } })).status).toBe(503);
  });

  it("reports stored runtime data and does not claim unconfigured operations succeeded", async () => {
    const headers = { Authorization: "Bearer synthetic-test-token" };
    const status = await request("/api/runtime/status", { headers });
    expect(status.status).toBe(200);
    expect(await status.json()).toMatchObject({ source: "Stored kernel process states", processes: expect.any(Array) });
    const legacy = await request("/api/runtime", { headers });
    expect(legacy.status).toBe(200);
    expect(await legacy.json()).toMatchObject({ source: "Stored kernel process states" });
    const health = await request("/api/runtime/health", { headers });
    expect(await health.json()).toMatchObject({ services: expect.any(Array), sampledAt: expect.any(String) });
    const topology = await request("/api/architect/topology", { headers });
    expect(topology.status).toBe(200);
    expect(await topology.json()).toMatchObject({
      schemaVersion: 1, nodes: expect.any(Array), edges: expect.any(Array), sampledAt: expect.any(String),
    });
    expect((await request("/api/topology", { headers })).status).toBe(200);
    expect((await request("/api/topology/", { headers })).status).toBe(200);
    expect((await request("/api/provenance", { headers })).status).toBe(503);
    for (const action of ["start", "stop", "restart"]) {
      expect((await request(`/api/icvs/example/${action}`, { method: "POST", headers })).status).toBe(405);
    }
    for (const [path, method] of [
      ["/api/simulations", "POST"],
      ["/api/simulations/example/replay", "POST"],
      ["/api/events", "POST"],
      ["/api/messages", "POST"],
      ["/api/provenance/example/verify", "POST"],
      ["/api/assets", "POST"],
      ["/api/architect/runtime", "GET"],
    ]) {
      const response = await request(path!, { method, headers });
      expect(response.status, path).toBe(503);
      expect(await response.json()).toMatchObject({ status: "UNCONFIGURED" });
    }
    const audit = await bindings.DB.prepare(
      "SELECT actor, status FROM access_audit WHERE resource = ? AND action = 'POST' ORDER BY rowid DESC LIMIT 1",
    ).bind("/api/icvs/example/start").first();
    expect(audit).toMatchObject({ actor: "governor", status: 405 });
  });
});

describe("host-bound kernel services", () => {
  async function projectFixture() {
    const { signStaffJwt } = await import("../src/staff-jwt");
    const { gatewayServices } = await import("../src/gateway");
    const { gateway } = await import("../../../services/api-gateway/src/index");
    const { Kernel } = await import("../../../max-core/runtime/index");
    const { captureRuntimeSnapshot, restoreRuntimeSnapshot } = await import("../../../max-core/runtime/recovery/RecoveryPolicy");
    const { ProvenanceRecorder } = await import("../../../max-core/provenance/ProvenanceRecorder");
    const local = { ...bindings, STAFF_JWT_SECRET: "synthetic-only-signing-key-at-least-32-characters" };
    const ownerId = "governor", sessionId = crypto.randomUUID(), icvId = "analysis-icv";
    const now = Date.now(), stamp = new Date(now).toISOString();
    await local.DB.batch([
      local.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,?,'Governor',?,?)")
        .bind(sessionId, ownerId, now, now + 60000),
      local.DB.prepare(`INSERT OR IGNORE INTO icv_registry(id,name,role,domain,status,supervisor,updated_by,created_at,updated_at)
        VALUES(?,?,'analysis','global','inactive','governor','governor',?,?)`).bind(icvId, icvId, stamp, stamp),
      local.DB.prepare("UPDATE icv_registry SET status='active' WHERE id=?").bind(icvId),
    ]);
    const token = await signStaffJwt(local, { userId: ownerId, role: "Governor", sessionId, tokenId: crypto.randomUUID() });
    const headers = { Authorization: `Bearer ${token}` };
    const created = await request("/api/projects", {
      method: "POST", headers: { ...headers, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ name: "Local project", module: "max-sport",
        steps: [{ key: "analysis", name: "Analyze input", capability: "analysis", dependsOn: [] }] }),
    }, local);
    expect(created.status).toBe(201);
    const { id: projectId } = await created.json() as { id: string };
    const event = { id: "one", entityId: projectId, source: icvId, type: "count", version: "1", timestamp: 1,
      payload: 1, dependencies: [] };
    const req = new Request("https://portal.test/api/icvs", { headers });
    return { local, req, headers, scope: { ownerId, sessionId, projectId, icvId }, event,
      Kernel, ProvenanceRecorder, gateway, gatewayServices, captureRuntimeSnapshot, restoreRuntimeSnapshot };
  }

  async function checkpointFixture() {
    const { local, req, scope, event, Kernel, ProvenanceRecorder } = await projectFixture();
    const { recoveredGatewayServices } = await import("../src/gateway");
    const { saveHostCheckpoint } = await import("../../../services/api-gateway/src/services/host-checkpoint");
    const { D1SyncStore, DurableObjectSync, MemoryStorage, SyncStorage } = await import("../../../max-core/index");
    await local.DB.prepare((env as unknown as { MAX_CORE_SCHEMA: string }).MAX_CORE_SCHEMA).run();
    const store = () => new SyncStorage(new MemoryStorage(),
      new DurableObjectSync(new D1SyncStore(local.DB, scope.projectId)), crypto.randomUUID());
    const initialize = vi.fn(async () => {});
    const execute = vi.fn(async () => {});
    const create = (initial: unknown) => {
      let value = initial;
      return { id: scope.icvId, name: "Analysis", initialize, execute, async shutdown() {},
        snapshotState: () => value, restoreState: (state: unknown) => { value = state; } };
    };
    const journal = new ProvenanceRecorder();
    journal.record({ ...event, payload: 4 });
    journal.record({ ...event, id: "two", dependencies: [event.id], timestamp: 2, payload: 3 });
    const save = (value: unknown) => {
      const source = new Kernel();
      source.icvs.register(create(value));
      return saveHostCheckpoint(store(), scope, source, journal);
    };
    const receipt = await save({ count: 2, total: 7 });
    const factory = vi.fn(() => create(null));
    const factories = { icvs: new Map([[scope.icvId, factory]]), objects: new Map() };
    type State = { total: number; count: number };
    // Only event inputs are available here. Neither the snapshot nor its result is the oracle.
    const replay = vi.fn(async (state: State = { total: 0, count: 0 }, item: { payload: unknown }) => {
      if (typeof item.payload !== "number") throw new Error("missing input");
      return { total: state.total + item.payload, count: state.count + 1 };
    });
    const recover = (storage = store(), digest = receipt) =>
      recoveredGatewayServices<State>(req, local, scope, storage, digest, factories, replay);
    const ledger = async () => Promise.all([
      local.DB.prepare("SELECT * FROM project_icv_operations WHERE project_id=? ORDER BY step_id"),
      local.DB.prepare("SELECT * FROM orchestration_steps WHERE project_id=? ORDER BY id"),
      local.DB.prepare("SELECT * FROM orchestration_events WHERE project_id=? ORDER BY id"),
      local.DB.prepare("SELECT * FROM max_core_records WHERE scope=? ORDER BY key"),
      local.DB.prepare(`SELECT r.* FROM orchestration_results r
        JOIN orchestration_steps s ON s.id=r.step_id WHERE s.project_id=? ORDER BY r.id`),
    ].map(async query => (await query.bind(scope.projectId).all()).results));
    const revoke = () => local.DB.prepare("UPDATE staff_sessions SET revoked_at=? WHERE id=?")
      .bind(Date.now(), scope.sessionId).run();
    return { local, req, scope, save, store, factory, create, initialize, execute, replay, recover, ledger, revoke };
  }

  it.each(["expired", "revoked"])("denies a %s session before any checkpoint access", async reason => {
    const f = await checkpointFixture();
    const storage = f.store();
    const calls = ["recover", "get", "set", "remove", "sync"] as const;
    const spies = calls.map(method => vi.spyOn(storage, method));
    if (reason === "expired") await f.local.DB.prepare("UPDATE staff_sessions SET expires_at=? WHERE id=?")
      .bind(Date.now() - 1, f.scope.sessionId).run();
    else await f.revoke();
    await expect(f.recover(storage)).rejects.toMatchObject({ status: 404 });
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    expect(f.replay).not.toHaveBeenCalled();
    expect(f.factory).not.toHaveBeenCalled();
  });

  it("rechecks authority between storage synchronization and checkpoint lookup", async () => {
    const f = await checkpointFixture();
    const storage = f.store();
    const get = vi.spyOn(storage, "get");
    const sync = storage.recover.bind(storage);
    vi.spyOn(storage, "recover").mockImplementationOnce(async () => {
      await sync();
      await f.revoke();
    });
    await expect(f.recover(storage)).rejects.toMatchObject({ status: 404 });
    expect(get).not.toHaveBeenCalled();
    expect(f.replay).not.toHaveBeenCalled();
  });

  it("compares replay with both the witnessed and reconstructed terminal state", async () => {
    const f = await checkpointFixture();
    await f.recover();
    for (const bad of [{ total: 8, count: 2 }, { total: 7 }, null]) {
      await expect(f.recover(f.store(), await f.save(bad))).rejects.toThrow("terminal state");
    }
    f.factory.mockImplementationOnce(() => ({ ...f.create({ count: 2, total: 8 }), restoreState() {} }));
    await expect(f.recover()).rejects.toThrow("terminal state");
  });

  async function startProject(f: Awaited<ReturnType<typeof checkpointFixture>>,
    infer: () => Promise<{ providerId: string; output: { text: string } }>) {
    // Use the signed Governor start and real assignment/claim path. Only inference is a fixture.
    const { handleProjectICV } = await import("../src/project-icv-gateway");

    const runtime = { ...f.local, PROJECT_ICV_EXECUTOR_ENABLED: "true" };
    const dispatch = vi.fn(async (url: string, init: RequestInit) => {
      const ctx = createExecutionContext();
      const response = await handleProjectICV(new Request(url, init), runtime, ctx, infer);
      await waitOnExecutionContext(ctx);
      return response;
    });
    const headers = new Headers(f.req.headers);
    headers.set("Content-Type", "application/json");
    headers.set("Idempotency-Key", crypto.randomUUID());
    const start = await request(`/api/projects/${f.scope.projectId}/start`, { method: "POST", headers, body: "{}" },
      { ...runtime, PROJECT_ICV_EXECUTOR: { fetch: dispatch } as unknown as Fetcher });
    expect(start.status).toBe(202);
    return dispatch;
  }

  it("refuses unavailable storage before replay or reconstruction", async () => {
    const f = await checkpointFixture();
    const store = f.store();
    vi.spyOn(store, "recover").mockRejectedValueOnce(new Error("offline"));
    const get = vi.spyOn(store, "get");
    await expect(f.recover(store)).rejects.toThrow("offline");
    expect(get).not.toHaveBeenCalled();
    expect(f.replay).not.toHaveBeenCalled();
    expect(f.factory).not.toHaveBeenCalled();
  });

  it("rechecks capability membership before an existing handle or restart can read", async ({ onTestFinished }) => {
    const f = await checkpointFixture();
    const reads = await f.recover();
    onTestFinished(async () => {
      await f.local.DB.prepare("UPDATE icv_registry SET role='analysis' WHERE id=?").bind(f.scope.icvId).run();
    });
    await f.local.DB.prepare("UPDATE icv_registry SET role='changed' WHERE id=?").bind(f.scope.icvId).run();
    await expect(reads.icvs!.list()).rejects.toMatchObject({ status: 404 });
    await expect(reads.provenanceEvents!.list()).rejects.toMatchObject({ status: 404 });
    const store = f.store();
    const recover = vi.spyOn(store, "recover");
    await expect(f.recover(store)).rejects.toMatchObject({ status: 404 });
    expect(recover).not.toHaveBeenCalled();
  });

  it("carries one Governor-authorized draft through witnessed bytes and two fresh stopped reads", async () => {
    const f = await checkpointFixture();
    const { Kernel, ProvenanceRecorder } = await import("../../../max-core/index");
    const { saveHostCheckpoint } = await import("../../../services/api-gateway/src/services/host-checkpoint");
    const { recoveredGatewayServices } = await import("../src/gateway");
    const infer = vi.fn(async () => ({ providerId: "workers-ai", output: { text: "Local draft" } }));
    const dispatch = await startProject(f, infer);
    const [operations, steps, , , results] = await f.ledger();
    expect(operations).toMatchObject([{ status: "completed" }]);
    expect(steps).toMatchObject([{ status: "review" }]);
    const draft = JSON.parse(String(operations![0]!.response));
    expect(draft).toMatchObject({ projectId: f.scope.projectId, icvId: f.scope.icvId,
      payload: { text: "Local draft", requiresReview: true } });
    expect(results).toMatchObject([{ step_id: draft.stepId }]);
    const source = new Kernel();
    source.icvs.register(f.create({ pending: draft.stepId, total: draft.payload.text.length }));
    const journal = new ProvenanceRecorder();
    await expect(saveHostCheckpoint(f.store(), f.scope, source, journal)).rejects.toThrow(/Incomplete/);
    journal.record({ id: draft.stepId, source: draft.icvId, entityId: draft.projectId, type: "draft",
      timestamp: 1, version: "1", dependencies: [], payload: draft.payload.text });
    const receipt = await saveHostCheckpoint(f.store(), f.scope, source, journal);
    const before = await f.ledger();
    for (let i = 0; i < 2; i++) {
      const reads = await recoveredGatewayServices(f.req, f.local, f.scope, f.store(), receipt,
        { icvs: new Map([[f.scope.icvId, f.factory]]), objects: new Map() }, async (_, event) => {
          if (event.type !== "draft" || typeof event.payload !== "string") throw new Error("Invalid draft");
          return { pending: event.id, total: event.payload.length };
        });
      expect(runtimeList(await reads.icvs!.list())).toMatchObject([{ id: draft.icvId, state: "STOPPED" }]);
      expect(provenanceList(await reads.provenanceEvents!.list())).toEqual([
        { id: draft.stepId, type: "draft", entityId: draft.projectId },
      ]);
      await expect(reads.icvs!.start(draft.icvId)).rejects.toMatchObject({ status: 404 });
      expect(await f.ledger()).toEqual(before);
    }
    expect(dispatch).toHaveBeenCalledOnce();
    expect(infer).toHaveBeenCalledOnce();
    expect(f.initialize).not.toHaveBeenCalled();
    expect(f.execute).not.toHaveBeenCalled();
  });

  it("restores twice without changing an uncertain operation, journal or checkpoint", async () => {
    const f = await checkpointFixture();
    const infer = vi.fn(async () => { throw new Error("unknown provider outcome"); });
    const dispatch = await startProject(f, infer);
    const before = await f.ledger();
    expect(before[0]).toMatchObject([{ status: "uncertain" }]);
    expect(before[4]).toEqual([]);
    for (let i = 0; i < 2; i++) {
      const reads = await f.recover();
      expect(await reads.icvs!.list()).toMatchObject([{ state: "STOPPED" }]);
      await expect(reads.icvs!.start(f.scope.icvId)).rejects.toMatchObject({ status: 404 });
      expect(await f.ledger()).toEqual(before);
    }
    expect(f.factory).toHaveBeenCalledTimes(2);
    expect(f.replay).toHaveBeenCalledTimes(4);
    expect(dispatch).toHaveBeenCalledOnce();
    expect(infer).toHaveBeenCalledOnce();
    expect(f.initialize).not.toHaveBeenCalled();
    expect(f.execute).not.toHaveBeenCalled();
  });

  it("honours revocation during factory reconstruction and on subsequent access", async () => {
    const f = await checkpointFixture();
    const before = await f.ledger();
    const prior = await f.recover();
    let revoked: ReturnType<typeof f.revoke> | undefined;
    f.factory.mockImplementationOnce(() => {
      revoked = f.revoke();
      return f.create(null);
    });
    await expect(f.recover()).rejects.toMatchObject({ status: 404 });
    expect((await revoked)?.meta.changes).toBe(1);
    await expect(prior.icvs!.list()).rejects.toMatchObject({ status: 404 });
    await expect(prior.provenanceEvents!.list()).rejects.toMatchObject({ status: 404 });
    await expect(f.recover()).rejects.toMatchObject({ status: 404 });
    expect(f.factory).toHaveBeenCalledTimes(2);
    expect(f.initialize).not.toHaveBeenCalled();
    expect(f.execute).not.toHaveBeenCalled();
    expect(await f.ledger()).toEqual(before);
  });

  it("scopes restored reads to the issuing session, project and active ICV", async () => {
    const { local, req, headers, scope: { ownerId, sessionId, projectId, icvId }, event,
      Kernel, ProvenanceRecorder, gateway, gatewayServices, captureRuntimeSnapshot, restoreRuntimeSnapshot } = await projectFixture();
    const source = new Kernel();
    const factory = (id: string) => () => ({ id, name: id, async initialize() { throw new Error("unexpected start"); },
      async execute() { throw new Error("unexpected execution"); }, async shutdown() {} });
    const icvs = new Map([icvId, "other"].map((id) => [id, factory(id)] as const));
    for (const create of icvs.values()) source.icvs.register(create());
    const kernel = await restoreRuntimeSnapshot(captureRuntimeSnapshot(source), { icvs, objects: new Map() });
    const recorder = new ProvenanceRecorder();
    recorder.record(event);
    recorder.record({ ...event, id: "foreign", entityId: "another" });
    recorder.record({ ...event, id: "private", source: "other" });
    recorder.record({ ...event, id: "mixed", dependencies: ["private"] });
    const host = { ownerId, sessionId, projectId, icvId, kernel, recorder };
    const services = gatewayServices(req, local, host);
    const read = (path: string, selected = services) => gateway.fetch(new Request(new URL(path, req.url), { headers }), { services: selected });
    expect(await (await read("/api/runtime/icvs")).json()).toEqual([expect.objectContaining({ id: icvId, state: "STOPPED" })]);
    expect((await read("/api/icvs/other/status")).status).toBe(404);
    expect(await (await read("/api/provenance")).json()).toEqual([event]);
    expect(await (await read("/api/provenance/one")).json()).toEqual(event);
    for (const id of ["foreign", "private", "mixed"]) expect((await read(`/api/provenance/${id}`)).status).toBe(404);
    for (const mismatch of [{ ownerId: "other" }, { sessionId: crypto.randomUUID() }, { projectId: "other" }, { icvId: "other" }]) {
      const denied = gatewayServices(req, local, { ...host, ...mismatch });
      expect((await read("/api/icvs", denied)).status).toBe(404);
      expect((await read("/api/provenance", denied)).status).toBe(404);
    }
    const anonymous = gatewayServices(new Request(req.url), local, host);
    await expect(anonymous.icvs!.list()).rejects.toMatchObject({ status: 404 });
    await expect(services.icvs!.start(icvId)).rejects.toMatchObject({ status: 404 });
    expect(kernel.running).toBe(false);
    await local.DB.prepare("UPDATE icv_registry SET status='suspended' WHERE id=?").bind(icvId).run();
    expect((await read("/api/provenance/one")).status).toBe(404);
    await local.DB.prepare("UPDATE icv_registry SET status='active' WHERE id=?").bind(icvId).run();
    expect((await read(`/api/icvs/${icvId}`)).status).toBe(200);
    const { recoveredGatewayServices } = await import("../src/gateway");
    const { saveHostCheckpoint } = await import("../../../services/api-gateway/src/services/host-checkpoint");
    const { D1SyncStore, DurableObjectSync, MemoryStorage, SyncStorage } = await import("../../../max-core/index");
    await local.DB.prepare((env as unknown as { MAX_CORE_SCHEMA: string }).MAX_CORE_SCHEMA).run();
    const store = () => new SyncStorage(new MemoryStorage(), new DurableObjectSync(new D1SyncStore(local.DB, "host")), crypto.randomUUID());
    const scope = { ownerId, sessionId, projectId, icvId };
    const isolated = new Kernel();
    isolated.icvs.register(factory(icvId)());
    const journal = new ProvenanceRecorder();
    journal.record(event);
    journal.record({ ...event, id: "two", dependencies: ["one"], payload: 2 });
    const digest = await saveHostCheckpoint(store(), scope, isolated, journal);
    let constructions = 0;
    const factories = { icvs: new Map([[icvId, () => { constructions++; return factory(icvId)(); }]]), objects: new Map() };
    const restored = await recoveredGatewayServices<number>(req, local, scope, store(), digest, factories, async (state = 0, item) => {
      if (state + 1 !== item.payload) throw new Error("divergence");
      return state + 1;
    });
    expect(await (await read("/api/runtime/icvs", restored)).json()).toEqual([expect.objectContaining({ state: "STOPPED" })]);
    const seen: string[] = [];
    await expect(recoveredGatewayServices(req, local, scope, store(), digest, factories, async (_, item) => {
      seen.push(item.id);
      await local.DB.prepare("UPDATE staff_sessions SET revoked_at=? WHERE id=?").bind(Date.now(), sessionId).run();
    })).rejects.toMatchObject({ status: 404 });
    expect(seen).toEqual(["one"]);
    expect(constructions).toBe(1);
    expect((await read("/api/provenance", restored)).status).toBe(404);
    expect((await read(`/api/icvs/${icvId}`)).status).toBe(404);
    expect((await read("/api/provenance")).status).toBe(404);
  });

  it("reports a restored kernel as stopped and refuses a mismatched identity without starting work", async () => {
    const { Kernel } = await import("../../../max-core/runtime/index");
    const { captureRuntimeSnapshot, restoreRuntimeSnapshot } = await import("../../../max-core/runtime/recovery/RecoveryPolicy");
    const { kernelServices } = await import("../../../services/api-gateway/src/index");
    const kernel = new Kernel();
    const factory = () => ({ id: "unit", name: "Unit", async initialize() { throw new Error("unexpected start"); },
      async execute() { throw new Error("unexpected execution"); }, async shutdown() {} });
    kernel.icvs.register(factory());
    const snapshot = captureRuntimeSnapshot(kernel);
    const restore = (name: string, input = snapshot) => restoreRuntimeSnapshot(input, {
      icvs: new Map([["unit", () => ({ ...factory(), name })]]), objects: new Map(),
    });
    await expect(restore("Other")).rejects.toThrow(/mismatch/);
    const descriptor = snapshot.icvs[0]!;
    await expect(restore("Unit", {
      ...snapshot, icvs: [{ ...descriptor, status: { ...descriptor.status, id: "other" } }],
    })).rejects.toThrow(/Invalid ICV snapshot/);
    const restored = await restore("Unit");
    const adapter = kernelServices(restored).icvs;
    const units = runtimeList(await adapter.list());
    expect(units).toEqual([await adapter.get("unit")]);
    expect(runtimeSummary(units)).toMatch(/0 of 1 running.*unverified.*Confirm identity and state/);
    expect(await adapter.get("unit")).toMatchObject({ id: "unit", state: "STOPPED" });
    expect(restored.running).toBe(false);
    expect(kernel.runtime.status("unit").state).toBe("CREATED");
  });

  it("distinguishes linked history from verified replay and from durable storage", async () => {
    const { ProvenanceRecorder } = await import("../../../max-core/provenance/ProvenanceRecorder");
    const { provenanceEventServices } = await import("../../../services/api-gateway/src/index");
    const source = new ProvenanceRecorder();
    const first = { id: "one", entityId: "fixture", timestamp: 1, type: "count", source: "unit", version: "1",
      dependencies: [], payload: 1 };
    source.record(first);
    source.record({ ...first, id: "two", dependencies: ["one"], timestamp: 2, payload: 2 });
    const exported = await provenanceEventServices(source).provenanceEvents.list();
    const restored = new ProvenanceRecorder();
    expect(await provenanceEventServices(restored).provenanceEvents.list()).toEqual([]);
    const replay = (recorder: typeof source) => recorder.verify<number>("fixture", (state = 0, event) => {
      if (event.payload !== state + 1) throw new Error("output divergence");
      return state + 1;
    });
    for (const event of exported) restored.record(event);
    expect(replay(restored)).toMatchObject({ valid: true, divergence: 0 });
    const altered = new ProvenanceRecorder();
    altered.record(first);
    altered.record({ ...exported[1]!, payload: 99 });
    expect(provenanceList(altered.list())).toEqual(provenanceList(restored.list()));
    expect(replay(altered)).toMatchObject({ valid: false, reason: "output divergence" });
    const partial = new ProvenanceRecorder();
    partial.record(exported[1]!);
    expect(() => provenanceList(partial.list())).toThrow(/dependency/);
    expect(replay(partial).valid).toBe(false);
  });
  it("requires the entity predecessor even when another entity supplies a valid dependency", async () => {
    const { ProvenanceRecorder } = await import("../../../max-core/provenance/ProvenanceRecorder");
    const { provenanceEventServices } = await import("../../../services/api-gateway/src/index");
    for (const dependencies of [["b"], ["a", "b"]]) {
      const recorder = new ProvenanceRecorder();
      const first = { id: "a", entityId: "first", timestamp: 1, type: "count", source: "unit", version: "1",
        dependencies: [], payload: 1 };
      recorder.record(first);
      recorder.record({ ...first, id: "b", entityId: "second", dependencies: ["a"] });
      recorder.record({ ...first, id: "c", dependencies, payload: 2 });
      const replay = (entityId: string) => recorder.verify<number>(entityId, (state = 0, event) => {
        if (event.payload !== state + 1) throw new Error("output divergence");
        return state + 1;
      });
      const history = await provenanceEventServices(recorder).provenanceEvents.list();
      const linked = dependencies.includes("a");
      expect(replay("first").valid).toBe(linked);
      expect(replay("second").valid).toBe(true);
      if (linked) expect(provenanceList(history)).toHaveLength(3);
      else expect(() => provenanceList(history)).toThrow(/previous event/);
    }
  });

  it("starts an ICV and routes events and messages through the actual kernel", async () => {
    const { Kernel } = await import("../../../max-core/runtime/index");
    const { gateway, kernelServices, provenanceEventServices } = await import("../../../services/api-gateway/src/index");
    const { ProvenanceRecorder } = await import("../../../max-core/provenance/ProvenanceRecorder");
    const kernel = new Kernel();
    const recorder = new ProvenanceRecorder();
    recorder.record({ id: "record-1", type: "SPORTS.RESULT", source: "sports", timestamp: 100,
      entityId: "game-1", payload: {}, dependencies: [], version: "1" });
    const received: string[] = [];
    let close: (() => void) | undefined;
    kernel.icvs.register({
      id: "markets", name: "Markets",
      async initialize(context) {
        const off = context.events.subscribe("SPORTS.RESULT", async () => { received.push("event"); });
        const unregister = context.messages.register("markets", async () => { received.push("message"); });
        close = () => { off(); unregister(); };
      },
      async execute() {},
      async shutdown() { close?.(); },
    });
    const services = {
      ...kernelServices(kernel),
      ...provenanceEventServices(recorder),
      domains: { async list() { return []; }, async get() { return null; } },
      runtime: { async status() { return Response.json({}); }, async health() { return Response.json({}); } },
      architect: { async topology() { return Response.json({}); } },
    };
    const call = (path: string, options: RequestInit = {}) =>
      gateway.fetch(new Request(`https://portal.example${path}`, options), { services });
    expect((await call("/api/knowledge/sources")).status).toBe(503);
    expect((await call("/api/icvs/markets/start", { method: "POST" })).status).toBe(405);
    await kernel.runtime.start("markets");
    expect(runtimeList(await (await call("/api/icvs")).json())).toMatchObject([{ id: "markets", state: "RUNNING" }]);
    expect(provenanceList(await (await call("/api/provenance")).json())).toMatchObject([{ id: "record-1", entityId: "game-1" }]);
    expect(await (await call("/api/icvs/markets/status")).json()).toMatchObject({ id: "markets", state: "RUNNING" });
    expect((await call("/api/icvs/missing", {})).status).toBe(404);
    expect(await (await call("/api/provenance")).json()).toMatchObject([{ id: "record-1", entityId: "game-1" }]);
    expect(await (await call("/api/provenance/record-1")).json()).toMatchObject({ id: "record-1" });
    expect((await call("/api/provenance/missing")).status).toBe(404);
    const event = { id: "event-1", type: "SPORTS.RESULT", source: "sports", timestamp: 100, payload: { gameId: "1" } };
    const message = { id: "message-1", from: "sports", to: "markets", action: "REVIEW", timestamp: 100, payload: {} };
    expect((await call("/api/events", { method: "POST", body: JSON.stringify(event) })).status).toBe(200);
    expect((await call("/api/messages", { method: "POST", body: JSON.stringify(message) })).status).toBe(200);
    expect(received).toEqual(["event", "message"]);
    expect((await call("/api/events", { method: "POST", body: JSON.stringify({ id: "invalid" }) })).status).toBe(400);
    expect((await call("/api/events", { method: "POST", body: "x".repeat(65537) })).status).toBe(413);
    expect((await call("/api/icvs/markets/stop", { method: "POST" })).status).toBe(405);
    await kernel.runtime.stop("markets");
    expect(kernel.runtime.status("markets").state).toBe("STOPPED");
    const created = await call("/api/assets", { method: "POST", body: JSON.stringify({ name: "court" }) });
    expect(created.status).toBe(201);
    const asset = await created.json() as { identity: { id: string }; state: { name: string } };
    expect(asset.state.name).toBe("court");
    expect(kernel.objects.get(asset.identity.id)?.identity.type).toBe("asset");
    expect(await (await call("/api/assets")).json()).toEqual([asset]);
  });
});

describe("host-bound simulation service", () => {
  it("creates a registered model, advances it and verifies real provenance", async () => {
    const { gateway, simulationServices, provenanceEventServices } = await import("../../../services/api-gateway/src/index");
    const { ProvenanceRecorder } = await import("../../../max-core/provenance/ProvenanceRecorder");
    const recorder = new ProvenanceRecorder();
    recorder.record({ id: "sim-1", source: "test", type: "event", timestamp: 1, entityId: "entity", payload: {}, dependencies: [], version: "1" });
    let diverge = false;
    const models = new Map([["counter", {
      id: "counter", version: "1", initial: { value: 0 } as Record<string, unknown>,
      dependencies: ["counter-v1"], confidence: 1,
      step: (state: Readonly<Record<string, unknown>>, context: { inputs: Readonly<Record<string, unknown>> }) =>
        ({ value: Number(state.value) + Number(context.inputs.add) + (diverge ? 1 : 0) }),
    }]]);
    const services = {
      ...simulationServices(models, () => "sim-1"),
      ...provenanceEventServices(recorder),
      domains: { async list() { return []; }, async get() { return null; } },
      runtime: { async status() { return Response.json({}); }, async health() { return Response.json({}); } },
      architect: { async topology() { return Response.json({}); } },
    };
    const call = (path: string, options: RequestInit = {}) =>
      gateway.fetch(new Request(`https://portal.example${path}`, options), { services });
    const unknown = await call("/api/simulations", { method: "POST", body: JSON.stringify({ modelId: "missing" }) });
    expect(unknown.status).toBe(404);
    const created = await call("/api/simulations", { method: "POST", body: JSON.stringify({ modelId: "counter" }) });
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ id: "sim-1", tick: 0, state: { value: 0 } });
    expect((await call("/api/simulations/sim-1/replay", { method: "POST" })).status).toBe(409);
    for (const add of [2, 3]) {
      const response = await call("/api/simulations/sim-1/advance", { method: "POST", body: JSON.stringify({ inputs: { add } }) });
      expect(response.status).toBe(200);
    }
    const record = await (await call("/api/provenance/sim-1")).json() as { records: unknown[] };
    expect(record.records).toHaveLength(2);
    expect(await (await call("/api/provenance/sim-1/verify", { method: "POST" })).json()).toEqual({ valid: true, divergence: 0 });
    diverge = true;
    expect(await (await call("/api/simulations/sim-1/replay", { method: "POST" })).json()).toEqual({ valid: false, divergence: 1 });
  });
});
