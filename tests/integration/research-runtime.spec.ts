import { report } from "./individual-report";
import { authorityEvent } from "../../apps/worker/src/research-authority";
import { ProvenanceRecorder } from "../../max-core/provenance/ProvenanceRecorder";
import { applyD1Migrations, createExecutionContext, createScheduledController, env, reset, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../../apps/worker/src/index";
import { claimPendingResearchExecution, heartbeatResearchExecution, recoverResearchExecutions, runResearchDemonstration, sweepExpiredResearchExecutions, type ResearchExecution } from "../../apps/worker/src/research-execution";
import type { Env } from "../../apps/worker/src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[]; TEST_ROLLBACKS: Record<string, string> };
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
async function call(path: string, method = "GET", body?: unknown, token = "synthetic-test-token", key: string = crypto.randomUUID(), overrides: Partial<Env> = {}) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, { method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(method === "POST" ? { "Idempotency-Key": key } : {}), "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), { ...bindings, ENV: "test", ENVIRONMENT: "test", ...overrides }, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
async function workflow() {
  const response = await call("/api/workflows", "POST", { name: "Research synthetic regulations", type: "research", module: "max-sport" });
  expect(response.status).toBe(201);
  return (await response.json() as { workflowId: string }).workflowId;
}
async function activateResearch() {
  const now = new Date().toISOString();
  await bindings.DB.prepare("INSERT OR IGNORE INTO icv_registry(id,name,role,domain,status,supervisor,created_at,updated_at,updated_by) VALUES('research-icv','Research ICV','research','global','inactive','bemax',?,?,'governor')").bind(now, now).run();
  await bindings.DB.prepare("UPDATE icv_registry SET status='active',updated_at=?,updated_by='governor' WHERE id='research-icv' AND status='inactive'").bind(now).run();
}
async function prepared() {
  await activateResearch();
  const id = await workflow();
  expect((await call(`/api/workflows/${id}/resolve`, "POST")).status).toBe(200);
  const response = await call("/api/assignments", "POST", { workflowId: id, icvId: "research-icv" });
  expect(response.status).toBe(201);
  return { workflowId: id, assignmentId: (await response.json() as { assignmentId: string }).assignmentId };
}
async function insertRunningExecution(execution: ResearchExecution, expired = false) {
  const expires = new Date(Date.now() + 300_000).toISOString();
  await bindings.DB.prepare("INSERT INTO research_executions(id,assignment_id,workflow_id,actor,request_id,status,started_at,expires_at,lease_owner,lease_acquired_at,lease_expires_at) VALUES(?,?,?,?,?,'running',?,?,?,?,?)")
    .bind(execution.id, execution.assignment_id, execution.workflow_id, execution.actor, execution.request_id, execution.started_at,
      expires, execution.lease_owner, execution.started_at, expires).run();
  if (expired) await bindings.DB.prepare("UPDATE research_executions SET expires_at='2000-01-01T00:00:00.000Z',lease_expires_at='2000-01-01T00:00:00.000Z' WHERE id=?").bind(execution.id).run();
}

describe("supervised research demonstration", () => {
  it("blocks the fencing migration while a legacy execution is running", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0052_research_assignment_revocation_reconciliation"]!);
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0032_research_execution_leases"]!);
    const now = new Date().toISOString();
    await bindings.DB.prepare("INSERT INTO research_executions(id,assignment_id,workflow_id,actor,request_id,status,started_at,expires_at) VALUES(?,?,?,?,?,'running',?,?)")
      .bind("legacy-execution", assignmentId, workflowId, "governor", crypto.randomUUID(), now, now).run();
    await expect(applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS)).rejects.toThrow(/CHECK/);
    expect(await bindings.DB.prepare("SELECT status FROM research_executions WHERE id='legacy-execution'").first()).toEqual({ status: "running" });
    const columns = await bindings.DB.prepare("PRAGMA table_info(research_executions)").all<{ name: string }>();
    expect(columns.results.map((column) => column.name)).not.toContain("lease_owner");
    await bindings.DB.prepare("UPDATE research_executions SET status='failed',failure_reason='synthetic drain',finished_at=? WHERE id='legacy-execution'").bind(now).run();
    await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  });
  it("does not enable runtime mutations in production before the release gates pass", async () => {
    const ctx = createExecutionContext();
    const response = await worker.fetch(new Request("https://portal.test/api/workflows/example/resolve", { method: "POST", headers: {
      Authorization: "Bearer synthetic-test-token", "Idempotency-Key": "synthetic-production-key" } }), { ...bindings, ENV: "production", ENVIRONMENT: "production" }, ctx);
    await waitOnExecutionContext(ctx);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "RUNTIME_003", retriable: false });
  });
  it("requires a configured source service before claiming real research", async () => {
    const { assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    const response = await call(`/api/runtime/assignments/${assignmentId}/execute`, "POST", undefined, "synthetic-test-token", crypto.randomUUID(), { RESEARCH_EXECUTION_MODE: "research" });
    expect(response.status).toBe(503);
    expect(await bindings.DB.prepare("SELECT status FROM icv_assignments WHERE id=?").bind(assignmentId).first()).toEqual({ status: "accepted" });
    expect(await bindings.DB.prepare("SELECT id FROM research_executions WHERE assignment_id=?").bind(assignmentId).first()).toBeNull();
  });
  it("reports configuration blockers for a new start without claiming work", async () => {
    const workflowId = await workflow();
    const path = `/api/runtime/workflows/${workflowId}`;
    const read = async (overrides: Partial<Env>) => (await call(path, "GET", undefined, "synthetic-test-token", crypto.randomUUID(), overrides)).json();
    expect(await read({})).toMatchObject({ nextExecutionMode: "demonstration", startBlocker: null });
    expect(await read({ RESEARCH_EXECUTION_MODE: "invalid" })).toMatchObject({ nextExecutionMode: null, startBlocker: "invalid_mode" });
    expect(await read({ RESEARCH_EXECUTION_MODE: "research", RESEARCH_SOURCE: undefined })).toMatchObject({ nextExecutionMode: "research", startBlocker: "source_unconfigured" });
    const unavailableSource = { fetch: async () => new Response(null, { status: 503 }) } as unknown as Fetcher;
    expect(await read({ RESEARCH_EXECUTION_MODE: "research", RESEARCH_SOURCE: unavailableSource })).toMatchObject({ nextExecutionMode: "research", startBlocker: null });
    expect(await bindings.DB.prepare("SELECT id FROM research_orchestration_jobs WHERE workflow_id=?").bind(workflowId).first()).toBeNull();
  });
  it("reports source setup without contacting a provider or starting work", async () => {
    const workflowId = await workflow();
    const path = `/api/runtime/workflows/${workflowId}`;
    const fetchSource = vi.fn(async () => new Response(null, { status: 503 }));
    const source = { fetch: fetchSource } as unknown as Fetcher;
    const noSource = await call(path, "GET", undefined, "synthetic-test-token", crypto.randomUUID(), {
      RESEARCH_SOURCE: undefined, RESEARCH_SOURCE_EMBEDDED_ENABLED: "false", BROWSER: undefined,
      WEB_DOMAIN_READER: undefined, RESEARCH_READER_QUOTA: undefined, RESEARCH_READER_DAILY_LIMIT: "0",
      RESEARCH_SOURCE_CATALOG: undefined, WEB_ALLOWED_DOMAINS: undefined,
    });
    expect(await noSource.json()).toMatchObject({ sourceSetup: {
      sourceAvailable: false, embeddedEnabled: false, browserBinding: false, readerBinding: false,
      quotaBinding: false, quotaConfigured: false, catalogValid: false,
    } });
    const configured = await call(path, "GET", undefined, "synthetic-test-token", crypto.randomUUID(), {
      RESEARCH_SOURCE: source, RESEARCH_SOURCE_EMBEDDED_ENABLED: "true", BROWSER: {} as Env["BROWSER"],
      WEB_DOMAIN_READER: {} as DurableObjectNamespace, RESEARCH_READER_QUOTA: {} as DurableObjectNamespace,
      RESEARCH_READER_DAILY_LIMIT: "2", WEB_ALLOWED_DOMAINS: "agency.gov",
      RESEARCH_SOURCE_CATALOG: JSON.stringify([{ url: "https://agency.gov/rules", title: "Rules", source: "Agency", publishedAt: new Date().toISOString(), keywords: ["regulations"] }]),
    });
    expect(await configured.json()).toMatchObject({ sourceSetup: {
      sourceAvailable: true, embeddedEnabled: true, browserBinding: true, readerBinding: true,
      quotaBinding: true, quotaConfigured: true, catalogValid: true,
    } });
    expect(fetchSource).not.toHaveBeenCalled();
    expect(await bindings.DB.prepare("SELECT id FROM research_orchestration_jobs WHERE workflow_id=?").bind(workflowId).first()).toBeNull();
  });
  it("stores cited source excerpts and leaves real research for Governor review", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    const source = { fetch: async (_input: unknown, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body))).toEqual({ query: "Research synthetic regulations" });
      return Response.json({ results: [{ title: "Synthetic regulator page", source: "Synthetic regulator", url: "https://regulator.gov/rules",
        publishedAt: new Date(Date.now() - 3600_000).toISOString(), accessedAt: new Date().toISOString(),
        pageStatus: "read", pageText: "Synthetic source text for testing." }] });
    } } as unknown as Fetcher;
    const started = await call(`/api/runtime/assignments/${assignmentId}/execute`, "POST", undefined, "synthetic-test-token", crypto.randomUUID(),
      { RESEARCH_EXECUTION_MODE: "research", RESEARCH_SOURCE: source });
    expect(started.status).toBe(200);
    expect(await started.json()).toMatchObject({ executionMode: "research" });
    expect(await (await call(`/api/runtime/workflows/${workflowId}`)).json()).toMatchObject({ executionMode: "research" });
    expect(await (await call(`/api/runtime/workflows/${workflowId}`)).json()).toMatchObject({ executionMode: "research", nextExecutionMode: "demonstration" });
    const result = await (await call(`/api/results/${workflowId}`)).json();
    expect(result).toMatchObject({ origin: "research", payload: { findings: [{ text: "Synthetic source text for testing.", citation: "source-1" }],
      citations: [{ id: "source-1", url: "https://regulator.gov/rules", tier: 1 }],
      freshness: { sourceCount: 1, sourceQualityScore: 100, confidence: "low" }, completedBy: "research-icv" } });
    expect(await (await call(`/api/workflows/${workflowId}`)).json()).toMatchObject({ status: "review" });
    expect((await call(`/api/workflows/${workflowId}/complete`, "POST", { reason: "Reviewed synthetic source evidence" })).status).toBe(200);
    expect(await (await call(`/api/workflows/${workflowId}`)).json()).toMatchObject({ status: "completed" });
  });
  it("schedules research after the source's requested retry delay", async () => {
    const { assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    let calls=0;
    const source={fetch:async()=>{calls++;return new Response(null,{status:429,headers:{"Retry-After":"120"}});}} as unknown as Fetcher;
    const start=Date.now();
    expect((await call(`/api/runtime/assignments/${assignmentId}/execute`, "POST", undefined, "synthetic-test-token", crypto.randomUUID(),
      { RESEARCH_EXECUTION_MODE:"research", RESEARCH_SOURCE:source })).status).toBe(200);
    const pending=await bindings.DB.prepare("SELECT status,retry_count,next_retry_at FROM research_executions WHERE assignment_id=?").bind(assignmentId).first<{status:string;retry_count:number;next_retry_at:string}>();
    expect(pending).toMatchObject({status:"running",retry_count:1});
    expect(Date.parse(pending!.next_retry_at)).toBeGreaterThanOrEqual(start+120_000);
    await recoverResearchExecutions(bindings.DB,source);
    expect(calls).toBe(1);
  });
  it("rejects stale regulatory sources without creating a result", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    const source = { fetch: async () => Response.json({ results: [{ title: "Synthetic old rules", source: "Synthetic regulator",
      url: "https://regulator.gov/rules", publishedAt: new Date(Date.now() - 31 * 86400_000).toISOString(),
      accessedAt: new Date().toISOString(), pageStatus: "read", pageText: "Old synthetic source text." }] }) } as unknown as Fetcher;
    expect((await call(`/api/runtime/assignments/${assignmentId}/execute`, "POST", undefined, "synthetic-test-token", crypto.randomUUID(),
      { RESEARCH_EXECUTION_MODE: "research", RESEARCH_SOURCE: source })).status).toBe(200);
    expect(await bindings.DB.prepare("SELECT status,failure_reason FROM research_executions WHERE assignment_id=?").bind(assignmentId).first())
      .toEqual({ status: "failed", failure_reason: "STALE_SOURCE" });
    expect((await call(`/api/results/${workflowId}`)).status).toBe(404);
    expect(await (await call(`/api/workflows/${workflowId}`)).json()).toMatchObject({ status: "failed" });
  });
  it("persists an assignment, claims it once, and automatically completes a labelled demonstration", async () => {
    const { workflowId, assignmentId } = await prepared();
    expect((await call(`/api/runtime/assignments/${assignmentId}/execute`, "POST")).status).toBe(409);
    expect((await call(`/api/assignments/${assignmentId}/accept`, "POST")).status).toBe(200);
    const claims = await Promise.all([call(`/api/runtime/assignments/${assignmentId}/execute`, "POST"), call(`/api/runtime/assignments/${assignmentId}/execute`, "POST")]);
    expect(claims.map((r) => r.status).sort()).toEqual([200, 409]);
    const result = await (await call(`/api/results/${workflowId}`)).json() as { summary: string; payload: { demonstration: boolean; findings: unknown[] } };
    expect(result).toMatchObject({ origin: "demonstration" });
    expect(result.summary).toContain("no research was performed");
    expect(result.payload).toEqual(expect.objectContaining({ demonstration: true, findings: [] }));
    const completed = await (await call(`/api/workflows/history/${workflowId}`)).json() as { workflow: { status: string }; transitions: { newStatus: string; actor: string }[] };
    expect(completed.workflow.status).toBe("completed");
    expect(completed.transitions.map((x) => x.newStatus)).toEqual(["draft", "queued", "running", "review", "completed"]);
    expect(completed.transitions.at(-1)?.actor).toBe("runtime-demonstration");
    const runtime = await (await call(`/api/runtime/workflows/${workflowId}`)).json() as { assignments: { status: string }[]; events: { event_type: string }[] };
    expect(runtime.assignments[0]?.status).toBe("completed");
    expect(runtime.events.map((x) => x.event_type)).toEqual(["workflow_created", "capability_resolved", "assignment_created", "assignment_accepted", "execution_started", "result_stored", "workflow_completed"]);
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS n FROM workflow_results WHERE workflow_id=?").bind(workflowId).first<{ n: number }>())?.n).toBe(1);
  });

  it("denies non-Governor execution and records the denial", async () => {
    const response = await call("/api/runtime/assignments/example/execute", "POST", undefined, "synthetic-operator-token");
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "AUTHZ_001" });
    const audit = await bindings.DB.prepare("SELECT event_type FROM security_audit WHERE actor='operator' AND event_type='permission_denied'").first();
    expect(audit).not.toBeNull();
  });

  it("preserves existing queue routes and resolves reserved workflow IDs through the runtime path", async () => {
    await activateResearch();
    const now = new Date().toISOString();
    const draft = { workflowId: "resolve", name: "Reserved path test", module: "max-sport", status: "draft", progress: 0,
      assignedIcvs: [], steps: [], createdAt: now, createdBy: "governor", correlationId: "route-correlation" };
    await bindings.DB.prepare(`INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload)
      VALUES(?,?,?,?,?,?,?,?,?,?,1,?)`).bind(draft.workflowId, draft.name, draft.module, draft.status, 0, draft.correlationId, "governor", now, now, "governor", JSON.stringify(draft)).run();
    expect((await call("/api/workflows/queue/resolve", "POST")).status).toBe(200);
    const reserved = { ...draft, workflowId: "queue", type: "research", status: "queued" };
    await bindings.DB.prepare(`INSERT INTO workflows(workflow_id,name,module_name,status,progress,correlation_id,created_by,created_at,updated_at,updated_by,revision,payload)
      VALUES(?,?,?,?,?,?,?,?,?,?,1,?)`).bind(reserved.workflowId, reserved.name, reserved.module, reserved.status, 0, "reserved-correlation", "governor", now, now, "governor", JSON.stringify(reserved)).run();
    expect((await call("/api/runtime/workflows/queue/resolve", "POST")).status).toBe(200);
  });

  it("rejects inactive research registrations and completion without a result", async () => {
    await activateResearch();
    const workflowId = await workflow();
    await bindings.DB.prepare("UPDATE icv_registry SET status='suspended',updated_at=? WHERE id='research-icv'").bind(new Date().toISOString()).run();
    try {
      const resolution = await call(`/api/workflows/${workflowId}/resolve`, "POST");
      expect(resolution.status).toBe(409);
      expect(await resolution.json()).toMatchObject({ code: "ICV_001" });
      expect((await call(`/api/workflows/${workflowId}/complete`, "POST", { reason: "No result" })).status).toBe(409);
      const current = await (await call(`/api/workflows/${workflowId}`)).json();
      expect(current).toMatchObject({ status: "queued" });
      expect(await bindings.DB.prepare("SELECT id FROM research_runtime_events WHERE workflow_id=? AND event_type='resolution_failed'").bind(workflowId).first()).not.toBeNull();
      expect(await bindings.DB.prepare("SELECT id FROM security_audit WHERE event_type='resolution_failed' AND details LIKE ?").bind(`%${workflowId}%`).first()).not.toBeNull();
    } finally { await bindings.DB.prepare("UPDATE icv_registry SET status='active',updated_at=? WHERE id='research-icv'").bind(new Date().toISOString()).run(); }
  });

  it("allows one active assignment under concurrent distinct requests", async () => {
    await activateResearch();
    const workflowId = await workflow();
    await call(`/api/runtime/workflows/${workflowId}/resolve`, "POST");
    const requests = await Promise.all([
      call("/api/assignments", "POST", { workflowId, icvId: "research-icv" }),
      call("/api/assignments", "POST", { workflowId, icvId: "research-icv" }),
    ]);
    expect(requests.map((response) => response.status).sort()).toEqual([201, 409]);
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS n FROM research_assignment_slots WHERE workflow_id=?").bind(workflowId).first<{ n: number }>())?.n).toBe(1);
  });

  it("replays assignment creation without creating a second assignment", async () => {
    await activateResearch();
    const workflowId = await workflow();
    await call(`/api/workflows/${workflowId}/resolve`, "POST");
    const body = { workflowId, icvId: "research-icv" };
    const first = await call("/api/assignments", "POST", body, "synthetic-test-token", "assignment-replay-key");
    const second = await call("/api/assignments", "POST", body, "synthetic-test-token", "assignment-replay-key");
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    const created = await first.json() as { assignmentId: string; replayed: boolean };
    expect(await second.json()).toMatchObject({ assignmentId: created.assignmentId, replayed: true });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM icv_assignments WHERE workflow_id=?").bind(workflowId).first()).toEqual({ n: 1 });
  });

  it("deduplicates concurrent result submissions and preserves the original", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    const now = new Date().toISOString();
    await expect(bindings.DB.prepare("INSERT INTO research_executions(id,assignment_id,workflow_id,actor,request_id,status,started_at,expires_at) VALUES(?,?,?,?,?,'running',?,?)")
      .bind(crypto.randomUUID(), assignmentId, workflowId, "governor", crypto.randomUUID(), now, now).run()).rejects.toThrow(/lease/);
    await insertRunningExecution({ id: crypto.randomUUID(), assignment_id: assignmentId, workflow_id: workflowId, actor: "governor",
      request_id: crypto.randomUUID(), status: "running", started_at: now, retry_count: 0, lease_owner: "manual-test-owner" });
    const body = { summary: "Synthetic manually submitted result", payload: { findings: [] } };
    const responses = await Promise.all([
      call(`/api/runtime/assignments/${assignmentId}/result`, "POST", body, "synthetic-test-token", "synthetic-result-key"),
      call(`/api/runtime/assignments/${assignmentId}/result`, "POST", body, "synthetic-test-token", "synthetic-result-key"),
    ]);
    expect(responses.map((x) => x.status).sort()).toEqual([200, 201]);
    const outputs = await Promise.all(responses.map((x) => x.json() as Promise<{ resultId: string; replayed: boolean }>));
    expect(outputs[0]?.resultId).toBe(outputs[1]?.resultId);
    expect(outputs.map((x) => x.replayed).sort()).toEqual([false, true]);
    const mismatch = await call(`/api/runtime/assignments/${assignmentId}/result`, "POST", { ...body, summary: "Altered" }, "synthetic-test-token", "synthetic-result-key");
    expect(mismatch.status).toBe(409);
    expect((await bindings.DB.prepare("SELECT COUNT(*) AS n FROM workflow_results WHERE workflow_id=?").bind(workflowId).first<{ n: number }>())?.n).toBe(1);
    expect(await (await call(`/api/results/${workflowId}`)).json()).toMatchObject({ ...body, origin: "manual" });
    expect(await (await call(`/api/workflows/${workflowId}`)).json()).toMatchObject({ status: "review" });
    const completion = await call(`/api/workflows/${workflowId}/complete`, "POST", { reason: "Reviewed submitted output" }, "synthetic-test-token", "manual-review-key");
    expect(completion.status).toBe(200);
    expect((await call(`/api/workflows/${workflowId}/complete`, "POST", { reason: "Reviewed submitted output" }, "synthetic-test-token", "manual-review-key")).status).toBe(200);
    const reviewed = async () => (await report(bindings))?.observations.find(row => row.assignmentId === assignmentId);
    expect(await reviewed()).toMatchObject({ review: "approved", reviewer: "governor" });
    await bindings.DB.prepare("UPDATE research_reviews SET actor='unrelated' WHERE workflow_id=?").bind(workflowId).run();
    expect(await reviewed()).toMatchObject({ review: null, reviewer: null, reviewedAt: null });
  });

  it("recovers a persisted execution abandoned before a result through the scheduled handler", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    const now = new Date().toISOString();
    const executionId = crypto.randomUUID();
    // Model an interrupted Worker after the execution claim has committed.
    await insertRunningExecution({ id: executionId, assignment_id: assignmentId, workflow_id: workflowId, actor: "governor",
      request_id: crypto.randomUUID(), status: "running", started_at: now, retry_count: 0, lease_owner: "interrupted-owner" }, true);
    expect(await (await call(`/api/workflows/${workflowId}`)).json()).toMatchObject({ status: "running" });
    const ctx = createExecutionContext();
    await worker.scheduled(createScheduledController({ cron: "* * * * *" }), { ...bindings, ENV: "test", ENVIRONMENT: "test" }, ctx);
    await waitOnExecutionContext(ctx);
    expect(await bindings.DB.prepare("SELECT status,retry_count FROM research_executions WHERE id=?").bind(executionId).first()).toEqual({ status: "completed", retry_count: 1 });
    expect(await (await call(`/api/results/${workflowId}`)).json()).toMatchObject({ payload: { demonstration: true } });
    expect(await (await call(`/api/workflows/${workflowId}`)).json()).toMatchObject({ status: "completed" });
  });

  it("claims an expired execution once when recovery workers run concurrently", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    const now = new Date().toISOString();
    const executionId = crypto.randomUUID();
    await insertRunningExecution({ id: executionId, assignment_id: assignmentId, workflow_id: workflowId, actor: "governor",
      request_id: crypto.randomUUID(), status: "running", started_at: now, retry_count: 0, lease_owner: "expired-owner" }, true);
    await Promise.all([recoverResearchExecutions(bindings.DB), recoverResearchExecutions(bindings.DB)]);
    expect(await bindings.DB.prepare("SELECT status,retry_count FROM research_executions WHERE id=?").bind(executionId).first()).toEqual({ status: "completed", retry_count: 1 });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM workflow_results WHERE workflow_id=?").bind(workflowId).first()).toEqual({ n: 1 });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM research_runtime_events WHERE workflow_id=? AND event_type='workflow_completed'").bind(workflowId).first()).toEqual({ n: 1 });
  });

  it("does not reclaim an execution with a valid lease", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    const now = new Date();
    const executionId = crypto.randomUUID();
    await insertRunningExecution({ id: executionId, assignment_id: assignmentId, workflow_id: workflowId, actor: "governor",
      request_id: crypto.randomUUID(), status: "running", started_at: now.toISOString(), retry_count: 0, lease_owner: "active-owner" });
    await recoverResearchExecutions(bindings.DB);
    expect(await bindings.DB.prepare("SELECT status,retry_count FROM research_executions WHERE id=?").bind(executionId).first()).toEqual({ status: "running", retry_count: 0 });
    expect(await bindings.DB.prepare("SELECT status FROM icv_assignments WHERE id=?").bind(assignmentId).first()).toEqual({ status: "running" });
    expect((await call(`/api/results/${workflowId}`)).status).toBe(404);
  });

  it("renews only the current unexpired owner", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    const now = new Date();
    const execution: ResearchExecution = { id: crypto.randomUUID(), assignment_id: assignmentId, workflow_id: workflowId,
      actor: "governor", request_id: crypto.randomUUID(), status: "running", started_at: now.toISOString(), retry_count: 0, lease_owner: "owner-a" };
    const initialExpiry = new Date(now.getTime() + 10_000).toISOString();
    await bindings.DB.prepare("INSERT INTO research_executions(id,assignment_id,workflow_id,actor,request_id,status,started_at,expires_at,lease_owner,lease_acquired_at,lease_expires_at) VALUES(?,?,?,?,?,'running',?,?,?,?,?)")
      .bind(execution.id, assignmentId, workflowId, execution.actor, execution.request_id, execution.started_at, initialExpiry, execution.lease_owner, execution.started_at, initialExpiry).run();
    expect(await heartbeatResearchExecution(bindings.DB, { ...execution, lease_owner: "owner-b" })).toBe(false);
    expect(await heartbeatResearchExecution(bindings.DB, execution)).toBe(true);
    const lease = await bindings.DB.prepare("SELECT lease_expires_at FROM research_executions WHERE id=?").bind(execution.id).first<{ lease_expires_at: string }>();
    expect(lease!.lease_expires_at > initialExpiry).toBe(true);
    await bindings.DB.prepare("UPDATE research_executions SET lease_expires_at='2000-01-01T00:00:00.000Z' WHERE id=?").bind(execution.id).run();
    expect(await heartbeatResearchExecution(bindings.DB, execution)).toBe(false);
  });

  it("requeues expired work, fences the old owner, and lets one new owner complete", async () => {
    const { workflowId, assignmentId } = await prepared();
    const observation=async()=> (await report(bindings))?.observations.find(r=>r.assignmentId===assignmentId);
    expect(await observation()).toMatchObject({phase:"assigned",executionId:null});
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    const now = new Date().toISOString();
    const old: ResearchExecution = { id: crypto.randomUUID(), assignment_id: assignmentId, workflow_id: workflowId,
      actor: "governor", request_id: crypto.randomUUID(), status: "running", started_at: now, retry_count: 0, lease_owner: "expired-owner" };
    await insertRunningExecution(old, true);
    expect(await observation()).toMatchObject({phase:"interrupted",executionId:old.id});
    await sweepExpiredResearchExecutions(bindings.DB);
    expect(await bindings.DB.prepare("SELECT status FROM icv_assignments WHERE id=?").bind(assignmentId).first()).toEqual({ status: "assigned" });
    expect(await bindings.DB.prepare("SELECT lease_owner,retry_count FROM research_executions WHERE id=?").bind(old.id).first()).toEqual({ lease_owner: null, retry_count: 1 });
    const claims = await Promise.all([claimPendingResearchExecution(bindings.DB, old.id), claimPendingResearchExecution(bindings.DB, old.id)]);
    const claimed = claims.filter((item): item is ResearchExecution => item !== null);
    expect(claimed).toHaveLength(1);
    expect(await observation()).toMatchObject({phase:"executing",executionId:old.id,interrupted:true});
    expect(claimed[0]!.lease_owner).not.toBe(old.lease_owner);
    expect(await bindings.DB.prepare("SELECT status FROM icv_assignments WHERE id=?").bind(assignmentId).first()).toEqual({ status: "running" });
    expect(await heartbeatResearchExecution(bindings.DB, old)).toBe(false);
    await runResearchDemonstration(bindings.DB, old);
    expect((await call(`/api/results/${workflowId}`)).status).toBe(404);
    await expect(bindings.DB.prepare(`INSERT INTO workflow_results(result_id,workflow_id,assignment_id,execution_id,icv_id,summary,payload,created_at,request_id,actor,request_hash,origin,lease_owner)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,'demonstration',?)`).bind(crypto.randomUUID(), workflowId, assignmentId, old.id, "research-icv", "stale", "{}", now, crypto.randomUUID(), old.actor, "hash", old.lease_owner).run()).rejects.toThrow(/lease/);
    await runResearchDemonstration(bindings.DB, claimed[0]!);
    expect(await (await call(`/api/workflows/${workflowId}`)).json()).toMatchObject({ status: "completed" });
    expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM workflow_results WHERE workflow_id=?").bind(workflowId).first()).toEqual({ n: 1 });
    expect(await observation()).toMatchObject({phase:"completed",executionId:old.id,origin:"demonstration",evidence:null,evidenceExpected:false});
    const events = await bindings.DB.prepare("SELECT event_type FROM research_runtime_events WHERE workflow_id=? ORDER BY rowid").bind(workflowId).all<{ event_type: string }>();
    expect(events.results.map((event) => event.event_type)).toEqual(["workflow_created", "capability_resolved", "assignment_created", "assignment_accepted", "execution_started", "lease_expired", "assignment_requeued", "retry_scheduled", "assignment_accepted", "execution_started", "result_stored", "workflow_completed"]);
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0032_research_execution_leases"]!)).rejects.toThrow(/CHECK/);
    expect(await bindings.DB.prepare("SELECT lease_owner FROM workflow_results WHERE workflow_id=?").bind(workflowId).first()).not.toBeNull();
  });

  it("leaves expired work queued while its ICV is suspended", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    const now = new Date().toISOString();
    const executionId = crypto.randomUUID();
    await insertRunningExecution({ id: executionId, assignment_id: assignmentId, workflow_id: workflowId, actor: "governor",
      request_id: crypto.randomUUID(), status: "running", started_at: now, retry_count: 0, lease_owner: "expired-owner" }, true);
    await bindings.DB.prepare("UPDATE icv_registry SET status='suspended',updated_at=? WHERE id='research-icv'").bind(now).run();
    try {
      await recoverResearchExecutions(bindings.DB);
      expect(await bindings.DB.prepare("SELECT status FROM icv_assignments WHERE id=?").bind(assignmentId).first()).toEqual({ status: "assigned" });
      expect(await claimPendingResearchExecution(bindings.DB, executionId)).toBeNull();
    } finally {
      await bindings.DB.prepare("UPDATE icv_registry SET status='active',updated_at=? WHERE id='research-icv'").bind(new Date().toISOString()).run();
    }
    await recoverResearchExecutions(bindings.DB);
    expect(await (await call(`/api/workflows/${workflowId}`)).json()).toMatchObject({ status: "completed" });
  });

  it("retries three temporary result persistence failures from the durable job", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    await bindings.DB.prepare("CREATE TRIGGER synthetic_result_failure BEFORE INSERT ON workflow_results BEGIN SELECT RAISE(ABORT,'database is locked'); END").run();
    try {
      expect((await call(`/api/runtime/assignments/${assignmentId}/execute`, "POST")).status).toBe(200);
      const pending = await bindings.DB.prepare("SELECT status,retry_count FROM research_executions WHERE assignment_id=?").bind(assignmentId).first<{ status: string; retry_count: number }>();
      expect(pending).toEqual({ status: "running", retry_count: 1 });
      for (let i = 0; i < 2; i++) {
        await bindings.DB.prepare("UPDATE research_executions SET expires_at='2000-01-01T00:00:00.000Z',next_retry_at='2000-01-01T00:00:00.000Z' WHERE assignment_id=?").bind(assignmentId).run();
        await recoverResearchExecutions(bindings.DB);
      }
      expect(await bindings.DB.prepare("SELECT status,retry_count FROM research_executions WHERE assignment_id=?").bind(assignmentId).first()).toEqual({ status: "running", retry_count: 3 });
    } finally { await bindings.DB.prepare("DROP TRIGGER synthetic_result_failure").run(); }
    await bindings.DB.prepare("UPDATE research_executions SET expires_at='2000-01-01T00:00:00.000Z',next_retry_at='2000-01-01T00:00:00.000Z' WHERE assignment_id=?").bind(assignmentId).run();
    await recoverResearchExecutions(bindings.DB);
    expect((await call(`/api/results/${workflowId}`)).status).toBe(200);
  });

  it("fails immediately on a permanent result error", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    await bindings.DB.prepare("CREATE TRIGGER synthetic_result_failure BEFORE INSERT ON workflow_results BEGIN SELECT RAISE(ABORT,'permanent validation failure'); END").run();
    try {
      await call(`/api/runtime/assignments/${assignmentId}/execute`, "POST");
      expect(await bindings.DB.prepare("SELECT status,retry_count FROM research_executions WHERE assignment_id=?").bind(assignmentId).first()).toEqual({ status: "failed", retry_count: 1 });
      expect(await (await call(`/api/workflows/${workflowId}`)).json()).toMatchObject({ status: "failed" });
      expect((await call(`/api/results/${workflowId}`)).status).toBe(404);
    } finally { await bindings.DB.prepare("DROP TRIGGER synthetic_result_failure").run(); }
  });

  it("records failure and an alert after five failed persistence attempts", async () => {
    const { workflowId, assignmentId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    await bindings.DB.prepare("CREATE TRIGGER synthetic_result_failure BEFORE INSERT ON workflow_results BEGIN SELECT RAISE(ABORT,'database is locked'); END").run();
    try {
      await call(`/api/runtime/assignments/${assignmentId}/execute`, "POST");
      for (let i = 0; i < 4; i++) {
        await bindings.DB.prepare("UPDATE research_executions SET expires_at='2000-01-01T00:00:00.000Z',next_retry_at='2000-01-01T00:00:00.000Z' WHERE assignment_id=?").bind(assignmentId).run();
        await recoverResearchExecutions(bindings.DB);
      }
      expect(await bindings.DB.prepare("SELECT status,retry_count FROM research_executions WHERE assignment_id=?").bind(assignmentId).first()).toEqual({ status: "failed", retry_count: 5 });
      expect(await (await call(`/api/workflows/${workflowId}`)).json()).toMatchObject({ status: "failed" });
      expect(await bindings.DB.prepare("SELECT id FROM security_alerts WHERE category='research_runtime' AND notes LIKE '%RUNTIME_005%'").first()).not.toBeNull();
    } finally { await bindings.DB.prepare("DROP TRIGGER synthetic_result_failure").run(); }
  });
  it.each(["in-flight","pending retry"] as const)("fails closed on session revocation during %s research", async (phase) => {
    const {workflowId, assignmentId} = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    const overrides: Partial<Env> = { STAFF_JWT_SECRET: "fixture-only-secret-for-research-session-fencing", RESEARCH_EXECUTION_MODE: "research" };
    const login = await call("/api/auth/login", "POST", {credential:"synthetic-test-token"}, "", crypto.randomUUID(), overrides);
    expect(login.status).toBe(200);
    const {sessionId,accessToken} = await login.json() as {sessionId:string;accessToken:string};
    const revoke = async () => {
      const response = await call("/api/auth/revoke","POST",{sessionId},accessToken,crypto.randomUUID(),overrides);
      expect(response.status).toBe(200);
    };
    const fetch = vi.fn(async () => {
      if (phase === "in-flight") {
        await revoke();
        return Response.json({ results: [{ title: "Synthetic regulator page", source: "Synthetic regulator", url: "https://regulator.gov/rules",
          publishedAt: new Date().toISOString(), accessedAt: new Date().toISOString(), pageStatus: "read", pageText: "Synthetic source text." }] });
      }
      return Response.json({}, {status:503});
    });
    overrides.RESEARCH_SOURCE = {fetch} as unknown as Fetcher;
    expect((await call(`/api/runtime/assignments/${assignmentId}/execute`,"POST",undefined,accessToken,crypto.randomUUID(),overrides)).status).toBe(200);
    if (phase === "pending retry") {
      await revoke();
      await bindings.DB.prepare("UPDATE research_executions SET expires_at=?,next_retry_at=? WHERE assignment_id=?")
        .bind("2000-01-01","2000-01-01",assignmentId).run();
    }
    await Promise.all([recoverResearchExecutions(bindings.DB,overrides.RESEARCH_SOURCE,true),recoverResearchExecutions(bindings.DB,overrides.RESEARCH_SOURCE,true)]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await bindings.DB.prepare("SELECT status,last_error FROM research_executions WHERE assignment_id=?").bind(assignmentId).first())
      .toEqual({status:"failed",last_error:"AUTH_004"});
    expect((await call(`/api/results/${workflowId}`)).status).toBe(404);
    const detail = await (await call(`/api/runtime/workflows/${workflowId}`)).json() as {events:{event_type:string}[]; assignments:{failureReason:string}[]};
    expect(detail.assignments[0]?.failureReason).toContain("AUTH_004");
    expect(detail.assignments[0]).toMatchObject({status:"failed"});
    expect(detail.events.filter(e => e.event_type === "assignment_reconciled")).toHaveLength(phase === "pending retry" ? 1 : 0);
    await expect(bindings.DB.prepare("UPDATE icv_assignments SET status='assigned' WHERE id=?").bind(assignmentId).run())
      .rejects.toThrow(/invalid ICV assignment transition/);
    expect((await call(`/api/runtime/workflows/${workflowId}`,"GET",undefined,"synthetic-second-governor-token")).status).toBe(404);
    expect(detail.events.map(e=>e.event_type)).toContain("execution_failed");
    expect(await bindings.DB.prepare("SELECT json_extract(details,'$.sessionId') AS issuer FROM research_runtime_events WHERE workflow_id=? AND event_type='execution_authorized'").bind(workflowId).first()).toEqual({issuer:sessionId});
    // Replay these three persisted facts only. Dependency links use the actual
    // grant/session and revocation records, not credentials or a simulated clock.
    const grant = await bindings.DB.prepare("SELECT id,created_at,actor,details FROM research_runtime_events WHERE workflow_id=? AND event_type='execution_authorized'").bind(workflowId).first<{id:string;created_at:string;actor:string;details:string}>();
    const revoked = await bindings.DB.prepare("SELECT id,created_at,user_id FROM staff_revocations WHERE target_session_id=?").bind(JSON.parse(grant!.details).sessionId).first<{id:string;created_at:number;user_id:string}>();
    const failed = await bindings.DB.prepare("SELECT id,created_at,actor FROM research_runtime_events WHERE workflow_id=? AND assignment_id=? AND event_type='execution_failed'").bind(workflowId,assignmentId).first<{id:string;created_at:string;actor:string}>();
    expect(JSON.parse(grant!.details).leaseDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(revoked!.user_id).toBe(grant!.actor);
    const replay = new ProvenanceRecorder();
    const common = {entityId:grant!.id,version:"1",payload:{workflowId,assignmentId}};
    replay.record({...common,id:grant!.id,source:"research_runtime_events",type:"grant",timestamp:Date.parse(grant!.created_at),dependencies:[]});
    replay.record({...common,id:revoked!.id,source:"staff_revocations",type:"revoke",timestamp:revoked!.created_at,dependencies:[grant!.id]});
    replay.record({...common,id:failed!.id,source:"research_runtime_events",type:"stop",timestamp:Date.parse(failed!.created_at),dependencies:[revoked!.id]});
    expect(replay.verify<string>(grant!.id,(before,event)=>{
      if ((event.type==="revoke" && before!=="grant") || (event.type==="stop" && before!=="revoke")) throw new Error("Invalid authority sequence");
      return event.type;
    }).valid).toBe(true);
  });

});

describe("MAX-002B revoked research retries", () => {
  const db = bindings.DB;
  const rollback = () => db.exec(bindings.TEST_ROLLBACKS["0052_research_assignment_revocation_reconciliation"]!);
  const upgrade = () => applyD1Migrations(db, bindings.TEST_MIGRATIONS);
  beforeEach(async () => { await reset(); await upgrade(); });
  const missing = ["grant", "session", "matching actor", "grant actor", "matching target", "revocation", "revocation record",
    "released lease", "assignment_requeued", "retry_scheduled", "matching attempt", "cleared retry", "timely revocation"] as const;

  // Use the real 0026/0032 release triggers. Only suppress individual facts in
  // negative fixtures. No sleeps: due time is in the past, revocation uses D1 time.
  async function released(omit?: typeof missing[number], scope: "single" | "all" | "reuse" = "single") {
    const { workflowId, assignmentId } = await prepared();
    expect((await call(`/api/assignments/${assignmentId}/accept`, "POST")).status).toBe(200);
    const old: ResearchExecution = { id: "original", assignment_id: assignmentId, workflow_id: workflowId,
      actor: "governor", request_id: "original-request", status: "running", started_at: "2020-01-01T00:00:00.000Z",
      retry_count: 0, lease_owner: "original-lease" };
    await db.prepare(`INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES
      ('issuer',?,'Governor',1,4102444800000),('other','governor','Governor',1,4102444800000)`)
      .bind(omit === "matching actor" ? "someone-else" : old.actor).run();
    await insertRunningExecution(old);
    if (omit !== "grant") await authorityEvent(db, old.id, omit === "session" ? "absent" : "issuer", "a".repeat(64)).run();
    if (omit === "grant actor") {
      await db.prepare("UPDATE research_runtime_events SET actor='other-actor' WHERE id='original'").run();
    }
    if (omit === "assignment_requeued" || omit === "retry_scheduled") {
      await db.prepare(`CREATE TRIGGER omit_fact BEFORE INSERT ON research_runtime_events
        WHEN NEW.event_type='${omit}' BEGIN SELECT RAISE(IGNORE); END`).run();
    }
    await db.prepare(`UPDATE research_executions SET retry_count=1,lease_owner=NULL,lease_acquired_at=NULL,
      lease_expires_at=NULL,expires_at='2000-01-01',next_retry_at='2000-01-01' WHERE id='original'`).run();
    if (omit === "revocation record") {
      await db.prepare("UPDATE staff_sessions SET revoked_at=round(unixepoch('now','subsec')*1000),revoked_reason='user_revoked' WHERE id='issuer'").run();
    } else if (scope === "reuse") {
      await db.prepare("INSERT INTO staff_refresh_tokens VALUES('used','other',1,4102444800000,2)").run();
      await db.prepare("INSERT INTO staff_refresh_replays VALUES('used','governor',round(unixepoch('now','subsec')*1000),'reuse')").run();
    } else if (omit !== "revocation") {
      const target = omit === "matching target" || scope === "all" ? "other" : "issuer";
      await db.prepare(`INSERT INTO staff_revocations SELECT 'revocation',id,id,user_id,?,'request','correlation',
        round(unixepoch('now','subsec')*1000)+? FROM staff_sessions WHERE id=?`)
        .bind(scope === "all" ? 1 : 0, omit === "timely revocation" ? 86400000 : 0, target).run();
    }
    return old;
  }

  const state = () => db.prepare(`SELECT a.status AS assignment,e.status AS execution,w.status AS workflow,
    (SELECT count(*) FROM research_assignment_slots WHERE assignment_id=a.id) AS slots,
    (SELECT count(*) FROM research_runtime_events WHERE assignment_id=a.id AND event_type='assignment_reconciled') AS events
    FROM research_executions e JOIN icv_assignments a ON e.assignment_id=a.id JOIN workflows w ON e.workflow_id=w.workflow_id
    WHERE e.id='original'`).first();
  const orphan = { assignment: "assigned", execution: "failed", workflow: "failed", slots: 1, events: 0 };
  const reconciled = { ...orphan, assignment: "failed", slots: 0, events: 1 };
  const directFailure = () => db.prepare(`UPDATE icv_assignments SET status='failed',
    completed_at=(SELECT finished_at FROM research_executions WHERE id='original') WHERE status='assigned'`).run();

  it.each(missing)("rejects live and backfill transitions without %s", async (omit) => {
    await released(omit);
    await db.prepare(`UPDATE research_executions SET status='failed',last_error='AUTH_004',
      failure_reason='AUTH_004: execution authority unavailable',finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
      lease_expires_at=?,retry_count=?,next_retry_at=? WHERE id='original'`)
      .bind(omit === "released lease" ? "2099-01-01" : null, omit === "matching attempt" ? 2 : 1,
        omit === "cleared retry" ? "2099-01-01" : null).run();
    expect(await state()).toEqual(orphan);
    await expect(directFailure()).rejects.toThrow(/invalid ICV assignment transition/);
    await rollback();
    await upgrade();
    expect(await state()).toEqual(orphan);
  });

  const interrupt = () => db.prepare(`CREATE TRIGGER interrupt_audit BEFORE INSERT ON research_runtime_events
    WHEN NEW.event_type='assignment_reconciled' BEGIN SELECT RAISE(ABORT,'audit interrupted'); END`).run();
  const resume = () => db.prepare("DROP TRIGGER interrupt_audit").run();
  const recover = () => recoverResearchExecutions(db, undefined, true);

  it("rolls back the whole failure on audit interruption and releases capacity once across racing and duplicate deliveries", async () => {
    const old = await released();
    await db.prepare("CREATE TABLE slot_deletions(id TEXT)").run();
    await db.prepare("CREATE TRIGGER count_release AFTER DELETE ON research_assignment_slots BEGIN INSERT INTO slot_deletions VALUES(OLD.assignment_id); END").run();
    await interrupt();
    await expect(recover()).rejects.toThrow(/audit interrupted/);
    expect(await state()).toEqual({ ...orphan, execution: "running", workflow: "running" });
    expect(await db.prepare("SELECT id FROM research_runtime_events WHERE event_type='execution_failed'").first()).toBeNull();
    await resume();
    await Promise.all([recover(), recover()]);
    await recover();
    await db.prepare(`INSERT INTO research_runtime_events SELECT 'redelivery',workflow_id,assignment_id,icv_id,
      correlation_id,actor,event_type,created_at,details FROM research_runtime_events WHERE event_type='execution_failed'`).run();
    expect(await state()).toEqual(reconciled);
    const trace = await report(bindings);
    expect(trace?.observations).toMatchObject([{assignmentId:old.assignment_id,revoked:true,interrupted:true,resultId:null}]);
    expect(trace?.baselines?.[0].current).toMatchObject({assignments:1,revoked:1,failures:0,delivery:{value:null}});
    expect((await db.prepare("SELECT id FROM slot_deletions").all()).results).toEqual([{ id: old.assignment_id }]);
    expect(await heartbeatResearchExecution(db, old, true)).toBe(false);
    expect(await claimPendingResearchExecution(db, old.id, true)).toBeNull();
    await runResearchDemonstration(db, old);
    await expect(db.prepare(`INSERT INTO workflow_results(result_id,workflow_id,assignment_id,execution_id,icv_id,summary,
      payload,created_at,request_id,actor,request_hash,origin,lease_owner)
      VALUES('late',?,?,?,'research-icv','late','{}',?,'late','governor','hash','demonstration',?)`)
      .bind(old.workflow_id, old.assignment_id, old.id, old.started_at, old.lease_owner).run()).rejects.toThrow(/lease/);
    expect(await db.prepare("SELECT result_id FROM workflow_results").first()).toBeNull();
    expect(await state()).toEqual(reconciled);
  });

  it.each(["all", "reuse"] as const)("recognizes account-wide revocation via %s", async (scope) => {
    await released(undefined, scope);
    await recover();
    expect(await state()).toEqual(reconciled);
  });

  it("upgrades an orphan atomically, restores 0032 on rollback, and preserves evidence across reapplication", async () => {
    await rollback();
    const guard = async () => (await db.prepare("SELECT sql FROM sqlite_master WHERE name='icv_assignment_transition_guard'").first<string>("sql"))!.replace(/\s+/g, " ");
    const originalGuard = await guard();
    const old = await released();
    await recover();
    expect(await state()).toEqual(orphan);
    await expect(directFailure()).rejects.toThrow(/invalid ICV assignment transition/);
    const history = async () => (await db.batch([
      db.prepare("SELECT id,workflow_id,icv_id,assigned_by,assigned_at,request_id,request_hash,reason FROM icv_assignments"),
      db.prepare("SELECT * FROM research_executions"), db.prepare("SELECT * FROM staff_sessions ORDER BY id"),
      db.prepare("SELECT * FROM staff_revocations"), db.prepare("SELECT * FROM workflow_history ORDER BY rowid"),
      db.prepare("SELECT * FROM research_runtime_events WHERE event_type!='assignment_reconciled' ORDER BY rowid"),
    ])).map(r => r.results);
    const before = await history();
    await interrupt();
    await expect(upgrade()).rejects.toThrow(/audit interrupted/);
    expect(await state()).toEqual(orphan);
    expect(await guard()).toEqual(originalGuard);
    await resume();
    await upgrade();
    expect(await state()).toEqual(reconciled);
    const event = () => db.prepare("SELECT * FROM research_runtime_events WHERE event_type='assignment_reconciled'").first<{details: string}>();
    const saved = await event();
    expect(JSON.parse(saved!.details)).toMatchObject({ executionId: old.id, from: "assigned", to: "failed", reason: "issuing_session_revoked" });
    expect(await db.prepare("SELECT completed_at=failed_at AS consistent FROM runtime_assignments").first()).toEqual({ consistent: 1 });
    await rollback();
    expect(await guard()).toEqual(originalGuard);
    expect(await state()).toEqual(reconciled);
    expect(await event()).toEqual(saved);
    expect(await claimPendingResearchExecution(db, old.id, true)).toBeNull();
    await upgrade();
    expect(await state()).toEqual(reconciled);
    expect(await event()).toEqual(saved);
    expect(await history()).toEqual(before);
    await expect(db.prepare("UPDATE icv_assignments SET status='assigned'").run()).rejects.toThrow(/invalid ICV assignment transition/);
  });

  it("repairs a reopened legacy row after downgrade without duplicating the existing event", async () => {
    await released();
    await recover();
    expect(await state()).toEqual(reconciled);
    await rollback();
    // Only the legacy 0032 guard permits this simulated partial state.
    await db.prepare("UPDATE icv_assignments SET status='assigned',completed_at=NULL WHERE status='failed'").run();
    await upgrade();
    expect(await state()).toEqual(reconciled);
  });

  it("retains the ordinary failure retry edge", async () => {
    const { assignmentId, workflowId } = await prepared();
    await call(`/api/assignments/${assignmentId}/accept`, "POST");
    await insertRunningExecution({ id: "ordinary", assignment_id: assignmentId, workflow_id: workflowId, actor: "governor",
      request_id: "request", status: "running", started_at: new Date().toISOString(), retry_count: 0, lease_owner: "lease" });
    await db.prepare(`UPDATE research_executions SET status='failed',failure_reason='SOURCE_ERROR',
      finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='ordinary'`).run();
    expect(await db.prepare("UPDATE icv_assignments SET status='assigned' WHERE status='failed' RETURNING id").first())
      .toEqual({ id: assignmentId });
  });
});
