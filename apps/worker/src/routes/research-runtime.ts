import { inventory, inventoryPrefix, InventoryError, inspectInventory, readyExecutor } from "../private-inventory.js";
import { allowsUnboundFixture, liveWriter } from "../session-write.js";
import { authorityEvent, researchReady, sessionFence } from "../research-authority.js";
import { sha256, staffIdentity } from "../access.js";
import { readObject } from "../customer-auth.js";
import { CapabilityResolutionError, D1CapabilityRegistry, resolveCapability } from "../icvs/capability-resolver.js";
import type { Env } from "../types.js";
import { runResearchExecution, type ResearchExecution as Execution } from "../research-execution.js";
import { processResearchStartup } from "../research-startup.js";
import { hasResearchCatalog } from "../research-source-gateway.js";
import { researchReaderDailyLimit } from "../research-reader-quota.js";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (code: string, message: string, status: number, retriable = false) => json({ code, message, error: message, correlationId: crypto.randomUUID(), retriable, ...(retriable ? { retryAfterSeconds: 5 } : {}) }, status);
const validId = (id: string) => /^[A-Za-z0-9_-]{1,120}$/.test(id);
const validKey = (key: string | null): key is string => key !== null && /^[\x21-\x7e]{8,255}$/.test(key);
const constraintFailure = (cause: unknown) => cause instanceof Error && /constraint|not ready|cannot be accepted|not active/i.test(cause.message);

type Assignment = { id: string; workflow_id: string; icv_id: string; status: string; assigned_at: string; request_hash: string | null; reason: string | null;
  retry_count?: number; failure_reason?: string | null; started_at?: string | null; completed_at?: string | null; next_retry_at?: string | null };
type Result = { result_id: string; workflow_id: string; assignment_id: string; icv_id: string; summary: string; payload: string; created_at: string; request_hash: string; request_id: string; result_origin: "demonstration" | "research" | "manual" };
const assignmentResponse = (a: Assignment) => ({ assignmentId: a.id, workflowId: a.workflow_id, icvId: a.icv_id, status: a.status, assignedAt: a.assigned_at,
  ...(a.reason ? { reason: a.reason } : {}), ...(a.retry_count !== undefined ? { retryCount: a.retry_count } : {}),
  ...(a.failure_reason ? { failureReason: a.failure_reason } : {}), ...(a.started_at ? { startedAt: a.started_at } : {}),
  ...(a.completed_at ? { completedAt: a.completed_at } : {}), ...(a.next_retry_at ? { nextRetryAt: a.next_retry_at } : {}) });
const resultResponse = (r: Result) => ({ resultId: r.result_id, workflowId: r.workflow_id, assignmentId: r.assignment_id, icvId: r.icv_id,
  status: "accepted", summary: r.summary, payload: JSON.parse(r.payload), createdAt: r.created_at, origin: r.result_origin });
const assignmentById = (db: D1Database, id: string) => db.prepare("SELECT a.id,a.workflow_id,a.icv_id,a.status,a.assigned_at,a.request_hash,a.reason,COALESCE(e.retry_count,0) AS retry_count,e.failure_reason,e.started_at,a.completed_at,e.next_retry_at FROM icv_assignments a LEFT JOIN research_executions e ON e.assignment_id=a.id WHERE a.id=?").bind(id).first<Assignment>();
const resultColumns = `r.result_id,r.workflow_id,r.assignment_id,r.icv_id,r.summary,r.payload,r.created_at,r.request_hash,r.request_id,
  CASE WHEN r.origin='demonstration' THEN 'demonstration' WHEN e.execution_mode='research' AND r.lease_owner IS NOT NULL THEN 'research' ELSE 'manual' END AS result_origin`;
const resultByWorkflow = (db: D1Database, id: string) => db.prepare(`SELECT ${resultColumns} FROM workflow_results r JOIN research_executions e ON e.id=r.execution_id WHERE r.workflow_id=?`).bind(id).first<Result>();
async function recordRuntimeFailure(db: D1Database, workflowId: string, actor: string, type: string, code: string) {
  const now = new Date().toISOString(), details = JSON.stringify({ code, workflowId });
  await db.batch([
    db.prepare(`INSERT INTO research_runtime_events(id,workflow_id,assignment_id,icv_id,correlation_id,actor,event_type,created_at,details)
      SELECT ?,workflow_id,NULL,NULL,correlation_id,?,?,?,? FROM workflows WHERE workflow_id=?`)
      .bind(crypto.randomUUID(), actor, type, now, details, workflowId),
    db.prepare("INSERT INTO security_audit(id,event_type,actor,role,resource,details,created_at) VALUES(?,?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), type, actor, "Governor", "research_runtime", details, now),
  ]);
}

export async function researchRuntimeApi(request: Request, env: Env, ctx: ExecutionContext): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  const reserved = new Set(["history", "queue", "cancel", "archive", "requeue"]);
  const legacyResolve = path.match(/^\/api\/workflows\/([^/]+)\/resolve$/);
  const legacyComplete = path.match(/^\/api\/workflows\/([^/]+)\/complete$/);
  const resolve = path.match(/^\/api\/runtime\/workflows\/([^/]+)\/resolve$/) ?? (legacyResolve && !reserved.has(legacyResolve[1]!) ? legacyResolve : null);
  const complete = path.match(/^\/api\/runtime\/workflows\/([^/]+)\/complete$/) ?? (legacyComplete && !reserved.has(legacyComplete[1]!) ? legacyComplete : null);
  const accept = path.match(/^\/api\/assignments\/([^/]+)\/accept$/);
  const assignment = path.match(/^\/api\/assignments\/([^/]+)$/);
  const execute = path.match(/^\/api\/runtime\/assignments\/([^/]+)\/execute$/);
  const submit = path.match(/^\/api\/runtime\/assignments\/([^/]+)\/result$/);
  const result = path.match(/^\/api\/results\/([^/]+)$/);
  const detail = path.match(/^\/api\/runtime\/workflows\/([^/]+)$/);
  const start = path.match(/^\/api\/runtime\/workflows\/([^/]+)\/start$/);
  const exporting = path === "/api/runtime/private-inventory";
  if (!exporting && !resolve && !complete && !accept && !assignment && !execute && !submit && !result && !detail && !start && path !== "/api/assignments") return null;
  const identity = await staffIdentity(request, env);
  if (!identity) return fail("AUTH_001", "Staff sign-in required", 401);
  if (identity.role !== "Governor") return fail("AUTHZ_001", "Governor permission required", 403);
  const id = (resolve ?? complete ?? accept ?? assignment ?? execute ?? submit ?? result ?? detail ?? start)?.[1];
  if (id !== undefined && !validId(id)) return fail("VALIDATION_FAILED", "Invalid identifier", 400);
  const mutating = request.method === "POST";
  const key = request.headers.get("Idempotency-Key");
  if (mutating && !validKey(key)) return fail("VALIDATION_FAILED", "Idempotency-Key must contain 8–255 visible characters", 400);
  const production = env.ENV?.toLowerCase() === "production" || env.ENVIRONMENT?.toLowerCase() === "production";
  if (mutating && ((production && env.RESEARCH_RUNTIME_ENABLED !== "true") || (!allowsUnboundFixture(env) && !identity.sessionId)))
    return fail("RUNTIME_003", "Research execution is not enabled in production for this session", 503);
  try {
    if (exporting && request.method === "GET") {
      const params = new URL(request.url).searchParams;
      const input: Record<string, unknown> = {};
      for (const [key, value] of params) {
        if (!["owner", "lifecycle", "offset", "limit"].includes(key) || Object.hasOwn(input,key)) throw new InventoryError(400);
        input[key] = key === "limit" || key === "offset" ? (/^\d{1,3}$/.test(value) ? Number(value) : NaN) : value;
      }
      return json(await inventory(env, identity, input, "export"));
    }
    if (id) {
      const byAssignment = accept || assignment || execute || submit;
      const foreign = byAssignment
        ? await env.DB.prepare("SELECT 1 FROM icv_assignments a JOIN workflows w ON w.workflow_id=a.workflow_id WHERE a.id=? AND w.created_by!=?").bind(id,identity.id).first()
        : await env.DB.prepare("SELECT 1 FROM workflows WHERE workflow_id=? AND created_by!=?").bind(id,identity.id).first();
      if (foreign) return fail(byAssignment ? "ASG_001" : "WF_002","Not found",404);
    }
    if (start && request.method === "POST") {
      type Job = { id: string; workflow_id: string; status: string; execution_mode: string };
      const byKey = () => env.DB.prepare("SELECT id,workflow_id,status,execution_mode FROM research_orchestration_jobs WHERE actor=? AND request_key=?").bind(identity.id, key).first<Job>();
      const previous = await byKey();
      if (previous) {
        if (previous.workflow_id !== id) return fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another workflow", 409);
        ctx.waitUntil(processResearchStartup(env, previous.id).catch(() => console.error("Research startup recovery is pending")));
        return json({ workflowId: id, status: previous.status, executionMode: previous.execution_mode, replayed: true, idempotencyKey: key });
      }
      const mode = env.RESEARCH_EXECUTION_MODE ?? "demonstration";
      if (mode !== "demonstration" && mode !== "research") return fail("RUNTIME_003", "Invalid research execution configuration", 503);
      if (mode === "research" && !env.RESEARCH_SOURCE) return fail("RUNTIME_003", "Research source service is not configured", 503);
      const workflow = await env.DB.prepare("SELECT workflow_id FROM workflows WHERE workflow_id=?").bind(id).first();
      if (!workflow) return fail("WF_002", "Workflow not found", 404);
      const jobId = crypto.randomUUID(), now = new Date().toISOString();
      try {
        const started = await env.DB.prepare(`INSERT INTO research_orchestration_jobs(id,workflow_id,actor,session_id,request_key,status,stage,next_attempt_at,created_at,updated_at,execution_mode)
          SELECT ?,?,?,?,?,'pending','resolve',?,?,?,? WHERE NOT EXISTS
            (SELECT 1 FROM icv_assignments WHERE workflow_id=? AND reason GLOB ? AND status!='failed')`)
          .bind(jobId, id, identity.id, identity.sessionId ?? null, key, now, now, now, mode, id, inventoryPrefix + '*').run();
        if (!started.meta.changes) return fail("ASG_003", "Private discovery requires explicit execution", 409);
      } catch (cause) {
        const concurrent = await byKey();
        if (concurrent) {
          if (concurrent.workflow_id !== id) return fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another workflow", 409);
          ctx.waitUntil(processResearchStartup(env, concurrent.id).catch(() => console.error("Research startup recovery is pending")));
          return json({ workflowId: id, status: concurrent.status, executionMode: concurrent.execution_mode, replayed: true, idempotencyKey: key });
        }
        return constraintFailure(cause) ? fail("WF_001", "A queued research workflow without an active startup is required", 409)
          : fail("RUNTIME_003", "Research startup is temporarily unavailable", 503, true);
      }
      ctx.waitUntil(processResearchStartup(env, jobId).catch(() => console.error("Research startup recovery is pending")));
      return json({ workflowId: id, status: "pending", executionMode: mode, replayed: false, idempotencyKey: key }, 202);
    }
    if (resolve && request.method === "POST") {
      const existing = await env.DB.prepare("SELECT workflow_id,capability,icv_id,resolved_at FROM research_resolutions WHERE actor=? AND request_id=?").bind(identity.id, key).first<{ workflow_id: string; capability: string; icv_id: string; resolved_at: string }>();
      if (existing) return existing.workflow_id === id ? json({ workflowId: id, capability: existing.capability, selectedIcv: existing.icv_id, resolvedAt: existing.resolved_at, replayed: true, idempotencyKey: key }) : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another workflow", 409);
      const workflow = await env.DB.prepare("SELECT status,payload FROM workflows WHERE workflow_id=?").bind(id).first<{ status: string; payload: string }>();
      if (!workflow) return fail("WF_002", "Workflow not found", 404);
      if (workflow.status !== "queued" || JSON.parse(workflow.payload).type !== "research") return fail("WF_001", "A queued research workflow is required", 409);
      let selected;
      try { selected = await resolveCapability(new D1CapabilityRegistry(env.DB), "research"); }
      catch (cause) { if (cause instanceof CapabilityResolutionError) { await recordRuntimeFailure(env.DB, id!, identity.id, "resolution_failed", cause.code); return fail(cause.code, cause.message, 409); } throw cause; }
      const now = new Date().toISOString();
      try { await env.DB.prepare("INSERT INTO research_resolutions(workflow_id,capability,icv_id,resolved_at,actor,request_id) VALUES(?,?,?,?,?,?)").bind(id, selected.capability, selected.icvId, now, identity.id, key).run(); }
      catch (cause) {
        const concurrent = await env.DB.prepare("SELECT workflow_id,capability,icv_id,resolved_at FROM research_resolutions WHERE actor=? AND request_id=?").bind(identity.id, key).first<{ workflow_id: string; capability: string; icv_id: string; resolved_at: string }>();
        if (concurrent) return concurrent.workflow_id === id ? json({ workflowId: id, capability: concurrent.capability, selectedIcv: concurrent.icv_id, resolvedAt: concurrent.resolved_at, replayed: true, idempotencyKey: key }) : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another workflow", 409);
        return constraintFailure(cause) ? fail("WF_001", "Workflow could not be resolved; refresh its state", 409)
          : fail("RUNTIME_001", "Resolution is temporarily unavailable", 503, true);
      }
      return json({ workflowId: id, capability: selected.capability, selectedIcv: selected.icvId, resolvedAt: now, replayed: false, idempotencyKey: key });
    }
    if (path === "/api/assignments" && request.method === "POST") {
      const body = await readObject(request).catch(() => null);
      if (!body || typeof body.workflowId !== "string" || !validId(body.workflowId) || body.icvId !== "research-icv" ||
          (body.reason !== undefined && (typeof body.reason !== "string" || body.reason.length > 500))) return fail("VALIDATION_FAILED", "A workflow and research ICV are required", 400);
      if (await env.DB.prepare("SELECT 1 FROM workflows WHERE workflow_id=? AND created_by!=?").bind(body.workflowId,identity.id).first()) return fail("WF_002","Workflow not found",404);
      let reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (reason.startsWith(inventoryPrefix)) throw new InventoryError(400);
      const discovery = body.discovery !== undefined;
      if (discovery) {
        if (reason) throw new InventoryError(400);
        const page = await inventory(env, identity, body.discovery, "assign");
        reason = inventoryPrefix + JSON.stringify(page.scope);
      }
      const hash = await sha256(JSON.stringify({ workflowId: body.workflowId, icvId: body.icvId, reason }));
      const existing = await env.DB.prepare("SELECT id,workflow_id,icv_id,status,assigned_at,request_hash,reason FROM icv_assignments WHERE assigned_by=? AND request_id=?").bind(identity.id, key).first<Assignment>();
      if (existing) return existing.request_hash === hash ? json({ ...assignmentResponse(existing), replayed: true, idempotencyKey: key }) : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another assignment", 409);
      const newId = crypto.randomUUID(), now = new Date().toISOString();
      try {
        const insert = discovery ? `SELECT ?,?,?,'assigned',?,?,?,?,? WHERE ${liveWriter}
          AND EXISTS (SELECT 1 FROM research_resolutions WHERE workflow_id=? AND icv_id='research-icv' AND capability='research')
          AND NOT EXISTS (SELECT 1 FROM research_orchestration_jobs WHERE workflow_id=? AND status IN ('pending','running','started'))`
          : "VALUES(?,?,?,'assigned',?,?,?,?,?)";
        const created = await env.DB.prepare(`INSERT INTO icv_assignments(id,workflow_id,icv_id,status,assigned_by,assigned_at,request_id,request_hash,reason) ${insert}`)
          .bind(newId, body.workflowId, body.icvId, identity.id, now, key, hash, reason || null,
            ...(discovery ? [identity.sessionId, identity.sessionId, identity.id, body.workflowId, body.workflowId] : [])).run();
        if (!created.meta.changes) return fail("ASG_003", "Resolved workflow without automatic startup required", 409);
      }
      catch (cause) {
        const replay = await env.DB.prepare("SELECT id,workflow_id,icv_id,status,assigned_at,request_hash,reason FROM icv_assignments WHERE assigned_by=? AND request_id=?").bind(identity.id, key).first<Assignment>();
        if (replay) return replay.request_hash === hash ? json({ ...assignmentResponse(replay), replayed: true, idempotencyKey: key }) : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another assignment", 409);
        if (constraintFailure(cause)) {
          const registration = await new D1CapabilityRegistry(env.DB).get("research-icv");
          if (registration && registration.status !== "active") {
            const code = registration.status === "archived" ? "ICV_003" : "ICV_001";
            await recordRuntimeFailure(env.DB, body.workflowId, identity.id, "assignment_rejected", code);
            return fail(code, "Research ICV is not active", 409);
          }
        }
        return constraintFailure(cause) ? fail("RUNTIME_002", "Assignment could not be created; check the workflow and ICV state", 409)
          : fail("RUNTIME_002", "Assignment service is temporarily unavailable", 503, true);
      }
      return json({ assignmentId: newId, workflowId: body.workflowId, icvId: body.icvId, status: "assigned", assignedAt: now, ...(reason ? { reason } : {}), replayed: false, idempotencyKey: key }, 201);
    }
    if (assignment && request.method === "GET") {
      const item = await assignmentById(env.DB, id!);
      return item ? json(assignmentResponse(item)) : fail("ASG_001", "Assignment not found", 404);
    }
    if (accept && request.method === "POST") {
      const existing = await env.DB.prepare("SELECT assignment_id FROM research_acceptances WHERE actor=? AND request_id=?").bind(identity.id, key).first<{ assignment_id: string }>();
      if (existing) return existing.assignment_id === id ? json({ ...assignmentResponse((await assignmentById(env.DB, id!))!), replayed: true, idempotencyKey: key }) : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another assignment", 409);
      if (!(await assignmentById(env.DB, id!))) return fail("ASG_001", "Assignment not found", 404);
      try { await env.DB.prepare("INSERT INTO research_acceptances(assignment_id,actor,accepted_at,request_id) VALUES(?,?,?,?)").bind(id, identity.id, new Date().toISOString(), key).run(); }
      catch (cause) {
        const concurrent = await env.DB.prepare("SELECT assignment_id FROM research_acceptances WHERE actor=? AND request_id=?").bind(identity.id, key).first<{ assignment_id: string }>();
        if (concurrent) return concurrent.assignment_id === id ? json({ ...assignmentResponse((await assignmentById(env.DB, id!))!), replayed: true, idempotencyKey: key }) : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another assignment", 409);
        return constraintFailure(cause) ? fail("ASG_003", "Assignment cannot be accepted", 409)
          : fail("RUNTIME_002", "Assignment service is temporarily unavailable", 503, true);
      }
      return json({ ...assignmentResponse((await assignmentById(env.DB, id!))!), replayed: false, idempotencyKey: key });
    }
    if (execute && request.method === "POST") {
      const prior = await env.DB.prepare("SELECT id,assignment_id,workflow_id,actor,request_id,status,started_at,retry_count,execution_mode FROM research_executions WHERE actor=? AND request_id=?").bind(identity.id, key).first<Execution>();
      if (prior) return prior.assignment_id === id ? json({ assignmentId: id, status: prior.status, startedAt: prior.started_at, executionMode: prior.execution_mode, replayed: true, idempotencyKey: key }) : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another execution", 409);
      const item = await assignmentById(env.DB, id!);
      if (!item) return fail("ASG_001", "Assignment not found", 404);
      if (item.status !== "accepted") {
        const concurrent = await env.DB.prepare("SELECT id,assignment_id,workflow_id,actor,request_id,status,started_at,retry_count,execution_mode FROM research_executions WHERE actor=? AND request_id=?").bind(identity.id, key).first<Execution>();
        if (concurrent) return concurrent.assignment_id === id ? json({ assignmentId: id, status: concurrent.status, startedAt: concurrent.started_at, executionMode: concurrent.execution_mode, replayed: true, idempotencyKey: key }) : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another execution", 409);
        return item.status === "running" || item.status === "completed"
          ? fail("ASG_005", "Assignment is already claimed", 409)
          : fail("ASG_003", "Assignment must be accepted before execution", 409);
      }
      const now = new Date();
      const mode = env.RESEARCH_EXECUTION_MODE ?? "demonstration";
      if (mode !== "demonstration" && mode !== "research") return fail("RUNTIME_003", "Invalid research execution configuration", 503);
      let inspect: ((approvalRef: string) => Promise<unknown>) | undefined;
      if (item.reason?.startsWith(inventoryPrefix)) {
        const scope = JSON.parse(item.reason.slice(inventoryPrefix.length));
        const approval = await readObject(request).catch(() => null);
        if (!identity.sessionId || !approval || approval.approveInventorySha256 !== scope.pageSha256) throw new InventoryError(403);
        if (mode !== "research") throw new InventoryError(503);
        await resolveCapability(new D1CapabilityRegistry(env.DB), "research");
        await inventory(env, identity, scope, "authorize");
        const executor = await readyExecutor(env);
        inspect = async approvalRef => {
          const page = await inventory(env, identity, scope, "dispatch");
          return inspectInventory(executor, page, approvalRef, item.id);
        };
      } else if (mode === "research" && !env.RESEARCH_SOURCE) return fail("RUNTIME_003", "Research source service is not configured", 503);
      const execution: Execution = { id: crypto.randomUUID(), assignment_id: id!, workflow_id: item.workflow_id, actor: identity.id, request_id: key!, status: "running", started_at: now.toISOString(), retry_count: 0, lease_owner: crypto.randomUUID(), execution_mode: mode };
      const expires = new Date(now.getTime() + 300_000).toISOString();
      try { const [created] = await env.DB.batch([env.DB.prepare(`INSERT INTO research_executions(id,assignment_id,workflow_id,actor,request_id,status,started_at,expires_at,lease_owner,lease_acquired_at,lease_expires_at,execution_mode) SELECT ?,?,?,?,?,'running',?,?,?,?,?,? WHERE ${liveWriter}`)
        .bind(execution.id, id, item.workflow_id, identity.id, key, execution.started_at, expires, execution.lease_owner, execution.started_at, expires, mode, identity.sessionId ?? null, identity.sessionId ?? null, identity.id), authorityEvent(env.DB, execution.id, identity.sessionId ?? null, await sha256(execution.lease_owner!))]);
        if (!created?.meta.changes) return fail("AUTH_004","Execution authority unavailable",401); }
      catch (cause) {
        const concurrent = await env.DB.prepare("SELECT id,assignment_id,workflow_id,actor,request_id,status,started_at,retry_count,execution_mode FROM research_executions WHERE actor=? AND request_id=?").bind(identity.id, key).first<Execution>();
        if (concurrent) return concurrent.assignment_id === id ? json({ assignmentId: id, status: concurrent.status, startedAt: concurrent.started_at, executionMode: concurrent.execution_mode, replayed: true, idempotencyKey: key }) : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another execution", 409);
        return constraintFailure(cause) ? fail("ASG_005", "Assignment is already claimed or is not ready", 409)
          : fail("RUNTIME_003", "Execution is temporarily unavailable", 503, true);
      }
      ctx.waitUntil(runResearchExecution(env.DB, execution, env.RESEARCH_SOURCE, !!inspect || !allowsUnboundFixture(env), inspect).catch(() => console.error("Research execution recovery is pending")));
      return json({ assignmentId: id, status: "running", startedAt: execution.started_at, executionMode: mode, replayed: false, idempotencyKey: key });
    }
    if (result && request.method === "GET") {
      const item = await resultByWorkflow(env.DB, id!);
      return item ? json(resultResponse(item)) : fail("WF_001", "Result not found", 404);
    }
    if (detail && request.method === "GET") {
      const workflow = await env.DB.prepare("SELECT workflow_id FROM workflows WHERE workflow_id=? AND json_extract(payload,'$.type')='research'").bind(id).first();
      if (!workflow) return fail("WF_002", "Research workflow not found", 404);
      const resolved = await env.DB.prepare("SELECT capability,icv_id,resolved_at FROM research_resolutions WHERE workflow_id=?").bind(id).first();
      const assignments = await env.DB.prepare("SELECT assignment_id AS id,workflow_id,icv_id,status,assigned_at,NULL AS request_hash,reason,retry_count,failure_reason,started_at,completed_at,next_retry_at FROM runtime_assignments WHERE workflow_id=? ORDER BY assigned_at DESC,assignment_id DESC").bind(id).all<Assignment>();
      const events = await env.DB.prepare("SELECT event_id AS id,event_type,assignment_id,icv_id,correlation_id,actor,created_at,details,severity,message FROM runtime_events WHERE workflow_id=? ORDER BY sequence").bind(id).all();
      const storedResult = await resultByWorkflow(env.DB, id!);
      const execution = await env.DB.prepare("SELECT execution_mode FROM research_executions WHERE workflow_id=?").bind(id).first<{ execution_mode: string }>();
      const startup = await env.DB.prepare("SELECT id,status,stage,retry_count,next_attempt_at,failure_code,execution_mode FROM research_orchestration_jobs WHERE workflow_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1").bind(id).first<{ execution_mode: string }>();
      const executionMode = execution?.execution_mode ?? startup?.execution_mode ?? env.RESEARCH_EXECUTION_MODE ?? "demonstration";
      const executionEnabled = (!production || env.RESEARCH_RUNTIME_ENABLED === "true") && (allowsUnboundFixture(env) || !!identity.sessionId);
      const configuredMode = env.RESEARCH_EXECUTION_MODE ?? "demonstration";
      const nextExecutionMode = configuredMode === "demonstration" || configuredMode === "research" ? configuredMode : null;
      const startBlocker = !executionEnabled ? "runtime_disabled" : !nextExecutionMode ? "invalid_mode"
        : nextExecutionMode === "research" && !env.RESEARCH_SOURCE ? "source_unconfigured" : null;
      const sourceSetup = {
        sourceAvailable: !!env.RESEARCH_SOURCE,
        embeddedEnabled: env.RESEARCH_SOURCE_EMBEDDED_ENABLED === "true",
        browserBinding: !!env.BROWSER,
        readerBinding: !!env.WEB_DOMAIN_READER,
        quotaBinding: !!env.RESEARCH_READER_QUOTA,
        quotaConfigured: !!researchReaderDailyLimit(env.RESEARCH_READER_DAILY_LIMIT),
        catalogValid: hasResearchCatalog(env),
      };
      return json({ executionEnabled, executionMode, nextExecutionMode, startBlocker, sourceSetup,
        startup, resolution: resolved, assignments: assignments.results.map(assignmentResponse), result: storedResult ? resultResponse(storedResult) : null, events: events.results });
    }
    if (complete && request.method === "POST") {
      const body = await readObject(request).catch(() => null);
      if (!body || typeof body.reason !== "string" || !body.reason.trim() || body.reason.length > 500) return fail("VALIDATION_FAILED", "A review reason is required", 400);
      const prior = await env.DB.prepare("SELECT workflow_id,reason FROM research_reviews WHERE actor=? AND request_id=?").bind(identity.id, key).first<{ workflow_id: string; reason: string }>();
      if (prior) return prior.workflow_id === id && prior.reason === body.reason.trim() ? json({ workflowId: id, status: "completed", replayed: true, idempotencyKey: key }) : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another review", 409);
      try { await env.DB.prepare("INSERT INTO research_reviews(workflow_id,actor,request_id,reason,reviewed_at) VALUES(?,?,?,?,?)").bind(id, identity.id, key, body.reason.trim(), new Date().toISOString()).run(); }
      catch (cause) {
        const concurrent = await env.DB.prepare("SELECT workflow_id,reason FROM research_reviews WHERE actor=? AND request_id=?").bind(identity.id, key).first<{ workflow_id: string; reason: string }>();
        if (concurrent) return concurrent.workflow_id === id && concurrent.reason === body.reason.trim() ? json({ workflowId: id, status: "completed", replayed: true, idempotencyKey: key }) : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another review", 409);
        return constraintFailure(cause) ? fail("WF_001", "A result awaiting review is required", 409)
          : fail("RUNTIME_004", "Review is temporarily unavailable", 503, true);
      }
      return json({ workflowId: id, status: "completed", replayed: false, idempotencyKey: key });
    }
    if (submit && request.method === "POST") {
      const body = await readObject(request).catch(() => null);
      if (!body || typeof body.summary !== "string" || !body.summary.trim() || body.summary.length > 2000 ||
          (body.payload !== undefined && (!body.payload || typeof body.payload !== "object" || Array.isArray(body.payload))))
        return fail("VALIDATION_FAILED", "A summary and optional object payload are required", 400);
      const summary = body.summary.trim(), payload = JSON.stringify(body.payload ?? {});
      const hash = await sha256(JSON.stringify({ assignmentId: id, summary, payload: JSON.parse(payload) }));
      const byKey = () => env.DB.prepare(`SELECT ${resultColumns} FROM workflow_results r JOIN research_executions e ON e.id=r.execution_id WHERE r.actor=? AND r.request_id=?`)
        .bind(identity.id, key).first<Result>();
      const replay = (stored: Result) => stored.request_hash === hash ? json({ ...resultResponse(stored), replayed: true, idempotencyKey: key })
        : fail("IDEMPOTENCY_CONFLICT", "Idempotency key was used for another result", 409);
      const prior = await byKey();
      if (prior) return replay(prior);
      const item = await assignmentById(env.DB, id!);
      if (!item) return fail("ASG_001", "Assignment not found", 404);
      if (item.reason?.startsWith(inventoryPrefix)) throw new InventoryError(403);
      const execution = await env.DB.prepare("SELECT id,lease_owner FROM research_executions WHERE assignment_id=? AND status='running'").bind(id).first<{ id: string; lease_owner: string | null }>();
      if (!execution) return fail("ASG_003", "Assignment is not executing", 409);
      const now = new Date().toISOString(), resultId = crypto.randomUUID();
      try { const inserted = await env.DB.prepare(`INSERT INTO workflow_results(result_id,workflow_id,assignment_id,execution_id,icv_id,summary,payload,created_at,request_id,actor,request_hash)
        SELECT ?,?,?,?,?,?,?,?,?,?,? FROM research_executions WHERE id=? AND lease_owner=? AND retry_count=0 AND status='running'
        AND (? IS (SELECT json_extract(m.details,'$.sessionId') FROM research_runtime_events m WHERE m.id=research_executions.id AND m.event_type='execution_authorized'))
        AND lease_expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
        AND ${researchReady} AND ${sessionFence(!allowsUnboundFixture(env))} AND actor=? AND (? IS NULL OR EXISTS (SELECT 1 FROM staff_sessions WHERE id=? AND revoked_at IS NULL AND expires_at>(julianday('now')-2440587.5)*86400000))`).bind(resultId, item.workflow_id, id, execution.id, item.icv_id, summary, payload, now, key, identity.id, hash, execution.id, execution.lease_owner, identity.sessionId ?? null, identity.id, identity.sessionId ?? null, identity.sessionId ?? null).run();
        if (!inserted.meta.changes) { const prior = await byKey(); return prior ? replay(prior) : fail("ASG_003", "Execution authority is not current", 409); } }
      catch (cause) { const concurrent = await byKey(); if (concurrent) return replay(concurrent);
        return constraintFailure(cause) ? fail("ASG_003", "Result already exists or assignment is not running", 409)
          : fail("RUNTIME_004", "Result persistence is temporarily unavailable", 503, true); }
      return json({ resultId, workflowId: item.workflow_id, assignmentId: id, icvId: item.icv_id, status: "accepted", summary,
        payload: JSON.parse(payload), createdAt: now, origin: "manual", replayed: false, idempotencyKey: key }, 201);
    }
    return fail("METHOD_NOT_ALLOWED", "Method not allowed", 405);
  } catch (error) {
    if (error instanceof InventoryError) return fail(error.status === 403 ? "AUTHZ_001" : error.status === 400 ? "VALIDATION_FAILED" : "RUNTIME_003", error.message, error.status);
    return fail("RUNTIME_004", "Runtime service is unavailable", 503, true);
  }
}
