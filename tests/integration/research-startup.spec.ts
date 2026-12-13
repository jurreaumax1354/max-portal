import { report } from "./individual-report";
import { applyD1Migrations, createExecutionContext, createScheduledController, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../../apps/worker/src/index";
import { processResearchStartup, recoverResearchStartups } from "../../apps/worker/src/research-startup";
import type { Env } from "../../apps/worker/src/types";
import { signStaffJwt } from "../../apps/worker/src/staff-jwt";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const runtime = { ...bindings, ENV: "test", ENVIRONMENT: "test" };
const syntheticQuota = { idFromName: (name: string) => name, get: () => ({ fetch: async () => new Response(null, { status: 204 }) }) } as unknown as DurableObjectNamespace;
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  const now = new Date().toISOString();
  await bindings.DB.prepare("INSERT INTO icv_registry(id,name,role,domain,status,updated_by,created_at,updated_at) VALUES('research-icv','Research ICV','research','global','inactive','governor',?,?)").bind(now, now).run();
  await bindings.DB.prepare("UPDATE icv_registry SET status='active',updated_at=? WHERE id='research-icv'").bind(now).run();
});
async function post(path: string, body: unknown, key = crypto.randomUUID(), overrides: Partial<Env> = {}) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, { method: "POST", headers: { Authorization: "Bearer synthetic-test-token", "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify(body) }), { ...runtime, ...overrides }, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
const input = { name: "Research synthetic regulations", module: "max-sport", type: "research" };
async function create() {
  const response = await post("/api/workflows", input);
  expect(response.status).toBe(201);
  return (await response.json() as { workflowId: string }).workflowId;
}
describe("durable research startup", () => {
  it("uses the embedded curated reader for supervised research and requires review", async () => {
    const calls: string[] = [];
    const reader = { idFromName: (host: string) => host, get: () => ({ fetch: async (_url: string, init: RequestInit) => {
      calls.push(JSON.parse(String(init.body)).url);
      return Response.json({ pageStatus: "read", pageText: "Synthetic regulator excerpt for review.",
        contentSha256: "a".repeat(64), fetchedAt: new Date().toISOString() });
    } }) } as unknown as DurableObjectNamespace;
    const settings: Partial<Env> = { RESEARCH_EXECUTION_MODE: "research", RESEARCH_SOURCE_EMBEDDED_ENABLED: "true",
      BROWSER: {} as Pick<BrowserRun, "quickAction">, WEB_DOMAIN_READER: reader, WEB_ALLOWED_DOMAINS: "agency.gov", RESEARCH_READER_QUOTA: syntheticQuota, RESEARCH_READER_DAILY_LIMIT: "2",
      RESEARCH_SOURCE_CATALOG: JSON.stringify([{ url: "https://agency.gov/rules", title: "Synthetic regulations", source: "Synthetic agency",
        publishedAt: new Date(Date.now() - 60_000).toISOString(), keywords: ["regulations"] }]) };
    const response = await post("/api/workflows", { ...input, autoExecute: true }, crypto.randomUUID(), settings);
    expect(response.status).toBe(201);
    const { workflowId } = await response.json() as { workflowId: string };
    expect(calls).toEqual(["https://agency.gov/rules"]);
    expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(workflowId).first()).toEqual({ status: "review" });
    const result = await bindings.DB.prepare("SELECT payload FROM workflow_results WHERE workflow_id=?").bind(workflowId).first<{ payload: string }>();
    expect(JSON.parse(result!.payload)).toMatchObject({ findings: [{ text: "Synthetic regulator excerpt for review.", citation: "source-1" }],
      citations: [{ url: "https://agency.gov/rules" }] });
    const trace = await report(runtime);
    expect(trace?.observations).toMatchObject([{workflowId,executionId:expect.any(String),origin:"research",review:null,
      evidence:{reportedConfidence:"low",sources:[{id:"source-1",sha256:expect.stringMatching(/^[a-f0-9]{64}$/)}]}}]);
    expect((await post(`/api/workflows/${workflowId}/complete`, { reason: "Reviewed synthetic source evidence" })).status).toBe(200);
  });
  it("fails before creating work when the embedded catalog is invalid", async () => {
    const response = await post("/api/workflows", { ...input, name: "Invalid embedded catalog", autoExecute: true }, crypto.randomUUID(),
      { RESEARCH_EXECUTION_MODE: "research", RESEARCH_SOURCE_EMBEDDED_ENABLED: "true", BROWSER: {} as Pick<BrowserRun, "quickAction">,
        WEB_DOMAIN_READER: {} as DurableObjectNamespace, WEB_ALLOWED_DOMAINS: "agency.gov", RESEARCH_SOURCE_CATALOG: "[]", RESEARCH_READER_QUOTA: syntheticQuota, RESEARCH_READER_DAILY_LIMIT: "2" });
    expect(response.status).toBe(503);
    expect(await bindings.DB.prepare("SELECT workflow_id FROM workflows WHERE name='Invalid embedded catalog'").first()).toBeNull();
  });
  it("recovers a pending research startup with the embedded source on a scheduled run", async () => {
    const id = await create(), now = new Date().toISOString();
    await bindings.DB.prepare(`INSERT INTO research_orchestration_jobs(id,workflow_id,actor,request_key,status,stage,next_attempt_at,created_at,updated_at,execution_mode)
      VALUES(?,?,?,?,'pending','resolve',?,?,?,'research')`).bind(crypto.randomUUID(), id, "governor", crypto.randomUUID(), now, now, now).run();
    const reader = { idFromName: (host: string) => host, get: () => ({ fetch: async () => Response.json({ pageStatus: "read",
      pageText: "Synthetic recovered evidence.", contentSha256: "a".repeat(64), fetchedAt: new Date().toISOString() }) }) } as unknown as DurableObjectNamespace;
    const ctx = createExecutionContext();
    await worker.scheduled(createScheduledController({ cron: "* * * * *" }), { ...runtime, RESEARCH_SOURCE_EMBEDDED_ENABLED: "true",
      BROWSER: {} as Pick<BrowserRun, "quickAction">, WEB_DOMAIN_READER: reader, WEB_ALLOWED_DOMAINS: "agency.gov", RESEARCH_READER_QUOTA: syntheticQuota, RESEARCH_READER_DAILY_LIMIT: "2",
      RESEARCH_SOURCE_CATALOG: JSON.stringify([{ url: "https://agency.gov/rules", title: "Synthetic regulations", source: "Synthetic agency",
        publishedAt: new Date(Date.now() - 60_000).toISOString(), keywords: ["regulations"] }]) }, ctx);
    await waitOnExecutionContext(ctx);
    expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(id).first()).toEqual({ status: "review" });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM workflow_results WHERE workflow_id=?").bind(id).first()).toEqual({ n: 1 });
  });
  it("creates and runs explicitly requested work without a browser coordinator", async () => {
    const response = await post("/api/workflows", { ...input, autoExecute: true });
    expect(response.status).toBe(201);
    const workflow = await response.json() as { workflowId: string; executionMode: string };
    expect(workflow.executionMode).toBe("demonstration");
    expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(workflow.workflowId).first()).toEqual({ status: "completed" });
    expect(await bindings.DB.prepare("SELECT status,stage FROM research_orchestration_jobs WHERE workflow_id=?").bind(workflow.workflowId).first()).toEqual({ status: "completed", stage: "execute" });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM workflow_results WHERE workflow_id=?").bind(workflow.workflowId).first()).toEqual({ n: 1 });
  });
  it("does not start a workflow created without explicit execution", async () => {
    const id = await create();
    await recoverResearchStartups(runtime);
    expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(id).first()).toEqual({ status: "queued" });
    expect(await bindings.DB.prepare("SELECT id FROM research_orchestration_jobs WHERE workflow_id=?").bind(id).first()).toBeNull();
  });
  it("requires an idempotency key for automatic startup on the legacy create route", async () => {
    const ctx = createExecutionContext();
    const response = await worker.fetch(new Request("https://portal.test/api/workflows/create", { method: "POST",
      headers: { Authorization: "Bearer synthetic-test-token", "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, autoExecute: true }) }), runtime, ctx);
    await waitOnExecutionContext(ctx);
    expect(response.status).toBe(400);
  });
  it("starts an already queued workflow exactly once", async () => {
    const id = await create();
    const [a, b] = await Promise.all([post(`/api/runtime/workflows/${id}/start`, {}, "same-start-key"), post(`/api/runtime/workflows/${id}/start`, {}, "same-start-key")]);
    expect([a.status, b.status].sort()).toEqual([200, 202]);
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM research_orchestration_jobs WHERE workflow_id=?").bind(id).first()).toEqual({ n: 1 });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM workflow_results WHERE workflow_id=?").bind(id).first()).toEqual({ n: 1 });
  });
  it("deduplicates concurrent automatic workflow requests", async () => {
    const key = crypto.randomUUID();
    const responses = await Promise.all([post("/api/workflows", { ...input, autoExecute: true }, key), post("/api/workflows", { ...input, autoExecute: true }, key)]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 201]);
    const bodies = await Promise.all(responses.map((response) => response.json() as Promise<{ workflowId: string }>));
    expect(bodies[0]!.workflowId).toBe(bodies[1]!.workflowId);
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM research_orchestration_jobs WHERE workflow_id=?").bind(bodies[0]!.workflowId).first()).toEqual({ n: 1 });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM workflow_results WHERE workflow_id=?").bind(bodies[0]!.workflowId).first()).toEqual({ n: 1 });
  });
  it("rolls back the workflow if its durable startup cannot be written", async () => {
    await bindings.DB.prepare("CREATE TRIGGER synthetic_startup_insert_failure BEFORE INSERT ON research_orchestration_jobs BEGIN SELECT RAISE(ABORT,'synthetic startup error'); END").run();
    try {
      const response = await post("/api/workflows", { ...input, name: "Synthetic atomic startup", autoExecute: true });
      expect(response.status).toBe(503);
      expect(await bindings.DB.prepare("SELECT workflow_id FROM workflows WHERE name='Synthetic atomic startup'").first()).toBeNull();
      expect(await bindings.DB.prepare("SELECT id FROM workflow_history WHERE workflow_name='Synthetic atomic startup'").first()).toBeNull();
    } finally { await bindings.DB.prepare("DROP TRIGGER synthetic_startup_insert_failure").run(); }
  });
  it("retries a temporary resolution failure after an interrupted request", async () => {
    await bindings.DB.prepare("CREATE TRIGGER synthetic_startup_failure BEFORE INSERT ON research_resolutions BEGIN SELECT RAISE(ABORT,'database is locked'); END").run();
    let id = "";
    try {
      const response = await post("/api/workflows", { ...input, autoExecute: true });
      id = (await response.json() as { workflowId: string }).workflowId;
      expect(await bindings.DB.prepare("SELECT status,stage,retry_count FROM research_orchestration_jobs WHERE workflow_id=?").bind(id).first()).toEqual({ status: "pending", stage: "resolve", retry_count: 1 });
    } finally { await bindings.DB.prepare("DROP TRIGGER synthetic_startup_failure").run(); }
    await bindings.DB.prepare("UPDATE research_orchestration_jobs SET next_attempt_at='2000-01-01T00:00:00.000Z' WHERE workflow_id=?").bind(id).run();
    await recoverResearchStartups(runtime);
    expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(id).first()).toEqual({ status: "completed" });
  });
  it("rejects a revoked session before creating a resolution", async () => {
    const id = await create();
    const now = Date.now(), timestamp = new Date(now).toISOString(), jobId = crypto.randomUUID(), sessionId = crypto.randomUUID();
    await bindings.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,?,'Governor',?,?)").bind(sessionId, "governor", now, now + 60000).run();
    await bindings.DB.prepare("INSERT INTO research_orchestration_jobs(id,workflow_id,actor,session_id,request_key,status,stage,next_attempt_at,created_at,updated_at) VALUES(?,?,?,?,?,'pending','resolve',?,?,?)")
      .bind(jobId, id, "governor", sessionId, crypto.randomUUID(), timestamp, timestamp, timestamp).run();
    await bindings.DB.prepare("UPDATE staff_sessions SET revoked_at=? WHERE id=?").bind(now, sessionId).run();
    await processResearchStartup(runtime, jobId);
    expect(await bindings.DB.prepare("SELECT status,failure_code FROM research_orchestration_jobs WHERE id=?").bind(jobId).first()).toEqual({ status: "failed", failure_code: "AUTH_004" });
    expect(await bindings.DB.prepare("SELECT workflow_id FROM research_resolutions WHERE workflow_id=?").bind(id).first()).toBeNull();
  });
  it("requires and rechecks a Governor JWT session for production startup", async () => {
    const now = Date.now(), sessionId = crypto.randomUUID();
    const production = { ...runtime, ENV: "production", ENVIRONMENT: "production", RESEARCH_RUNTIME_ENABLED: "true",
      STAFF_JWT_SECRET: "synthetic-only-signing-key-at-least-32-characters" };
    await bindings.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,?,'Governor',?,?)").bind(sessionId, "governor", now, now + 60000).run();
    const token = await signStaffJwt(production, { userId: "governor", role: "Governor", sessionId, tokenId: crypto.randomUUID() });
    const invoke = async (credential: string, name: string) => {
      const ctx = createExecutionContext();
      const response = await worker.fetch(new Request("https://portal.test/api/workflows", { method: "POST",
        headers: { Authorization: `Bearer ${credential}`, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ ...input, name, autoExecute: true }) }), production, ctx);
      await waitOnExecutionContext(ctx);
      return response;
    };
    const opaque = await invoke("synthetic-test-token", "Synthetic opaque production request");
    expect(opaque.status).toBe(503);
    expect(await bindings.DB.prepare("SELECT workflow_id FROM workflows WHERE name='Synthetic opaque production request'").first()).toBeNull();
    const jwt = await invoke(token, "Synthetic JWT production request");
    expect(jwt.status).toBe(201);
    const id = (await jwt.json() as { workflowId: string }).workflowId;
    expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(id).first()).toEqual({ status: "completed" });
    expect(await bindings.DB.prepare("SELECT session_id FROM research_orchestration_jobs WHERE workflow_id=?").bind(id).first()).toEqual({ session_id: sessionId });
  });
  it("resumes a job whose previous worker stopped after resolution", async () => {
    const id = await create();
    const now = new Date().toISOString(), jobId = crypto.randomUUID();
    await bindings.DB.prepare("INSERT INTO research_resolutions(workflow_id,capability,icv_id,resolved_at,actor,request_id) VALUES(?,'research','research-icv',?,'governor',?)")
      .bind(id, now, crypto.randomUUID()).run();
    await bindings.DB.prepare("INSERT INTO research_orchestration_jobs(id,workflow_id,actor,request_key,status,stage,next_attempt_at,created_at,updated_at) VALUES(?,?,?,?,'pending','resolve',?,?,?)")
      .bind(jobId, id, "governor", crypto.randomUUID(), now, now, now).run();
    await bindings.DB.prepare("UPDATE research_orchestration_jobs SET status='running',stage='assign',lease_token='dead-owner',lease_until='2000-01-01T00:00:00.000Z' WHERE id=?").bind(jobId).run();
    await Promise.all([recoverResearchStartups(runtime), recoverResearchStartups(runtime)]);
    expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(id).first()).toEqual({ status: "completed" });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM icv_assignments WHERE workflow_id=?").bind(id).first()).toEqual({ n: 1 });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM workflow_results WHERE workflow_id=?").bind(id).first()).toEqual({ n: 1 });
  });
  it("preserves research mode during recovery and holds the result for review", async () => {
    const id = await create(), now = new Date().toISOString(), jobId = crypto.randomUUID();
    await bindings.DB.prepare(`INSERT INTO research_orchestration_jobs(id,workflow_id,actor,request_key,status,stage,next_attempt_at,created_at,updated_at,execution_mode)
      VALUES(?,?,?,?,'pending','resolve',?,?,?,'research')`).bind(jobId, id, "governor", crypto.randomUUID(), now, now, now).run();
    const source = { fetch: async () => Response.json({ results: [{ title: "Synthetic agency source", source: "Synthetic agency", url: "https://agency.gov/rules",
      publishedAt: new Date(Date.now() - 3600_000).toISOString(), accessedAt: new Date().toISOString(), pageStatus: "read", pageText: "Synthetic regulation text." }] }) } as unknown as Fetcher;
    await recoverResearchStartups({ ...runtime, RESEARCH_EXECUTION_MODE: "demonstration", RESEARCH_SOURCE: source });
    expect(await bindings.DB.prepare("SELECT execution_mode FROM research_executions WHERE workflow_id=?").bind(id).first()).toEqual({ execution_mode: "research" });
    expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(id).first()).toEqual({ status: "review" });
    const result = await bindings.DB.prepare("SELECT origin,payload FROM workflow_results WHERE workflow_id=?").bind(id).first<{ origin: string; payload: string }>();
    expect(result!.origin).toBe("manual");
    expect(JSON.parse(result!.payload)).toMatchObject({ findings: [{ citation: "source-1" }], citations: [{ url: "https://agency.gov/rules" }] });
  });
  it("fails and alerts after repeated startup lease expiry", async () => {
    const id = await create();
    const now = new Date().toISOString(), jobId = crypto.randomUUID();
    await bindings.DB.prepare("INSERT INTO research_orchestration_jobs(id,workflow_id,actor,request_key,status,stage,next_attempt_at,created_at,updated_at) VALUES(?,?,?,?,'pending','resolve',?,?,?)")
      .bind(jobId, id, "governor", crypto.randomUUID(), now, now, now).run();
    await bindings.DB.prepare("UPDATE research_orchestration_jobs SET status='running',retry_count=2,lease_token='dead-owner',lease_until='2000-01-01T00:00:00.000Z' WHERE id=?").bind(jobId).run();
    await recoverResearchStartups(runtime);
    expect(await bindings.DB.prepare("SELECT status,failure_code FROM research_orchestration_jobs WHERE id=?").bind(jobId).first()).toEqual({ status: "failed", failure_code: "RUNTIME_005" });
    expect(await bindings.DB.prepare("SELECT id FROM security_alerts WHERE fingerprint=?").bind(`research-orchestration:${jobId}`).first()).not.toBeNull();
  });
  it("does not assign work to an inactive ICV", async () => {
    const id = await create(), now = new Date().toISOString();
    await bindings.DB.prepare("UPDATE icv_registry SET status='suspended',updated_at=? WHERE id='research-icv'").bind(now).run();
    try {
      const response = await post(`/api/runtime/workflows/${id}/start`, {});
      expect(response.status).toBe(202);
      expect(await bindings.DB.prepare("SELECT status,failure_code FROM research_orchestration_jobs WHERE workflow_id=?").bind(id).first()).toEqual({ status: "failed", failure_code: "ICV_001" });
      expect(await bindings.DB.prepare("SELECT id FROM icv_assignments WHERE workflow_id=?").bind(id).first()).toBeNull();
      expect(await bindings.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(id).first()).toEqual({ status: "queued" });
      expect(await bindings.DB.prepare("SELECT id FROM research_runtime_events WHERE workflow_id=? AND event_type='resolution_failed'").bind(id).first()).not.toBeNull();
    } finally { await bindings.DB.prepare("UPDATE icv_registry SET status='active',updated_at=? WHERE id='research-icv'").bind(new Date().toISOString()).run(); }
  });
});
