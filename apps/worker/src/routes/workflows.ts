import type { Env } from "../types.js";
import { sha256, staffIdentity } from "../access.js";
import { getSecuritySummary } from "../security-audit.js";
import { readObject } from "../customer-auth.js";
import { WorkflowEngine } from "../../../../runtime/workflow-engine/workflow-engine.js";
import type { Workflow, WorkflowStatus } from "../../../../runtime/workflow-engine/types.js";
import { D1WorkflowStore } from "../../../../services/workflow-history/repository.js";
import { getWorkflowEvents, listWorkflowHistory, listWorkflows } from "../../../../services/workflow-history/workflow-history.js";
import { hasWorkflowPermission, type WorkflowPermission } from "../../../../services/workflow-history/permissions.js";
import report from "../../../../registries/workflows/report-generation.json";
import { processResearchStartup } from "../research-startup.js";

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
const validId = (id: string) => /^[A-Za-z0-9_-]{1,120}$/.test(id);

export async function workflowsApi(request: Request, env: Env, ctx: ExecutionContext): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!/^\/api\/workflows(?:\/|$)/.test(path)) return null;
  const identity = await staffIdentity(request, env);
  if (!identity) return json({ error: "Staff sign-in required" }, 401);
  const permission: WorkflowPermission = path === "/api/workflows/history" ? "workflow.history.read"
    : /^\/api\/workflows\/history\//.test(path) ? "workflow.history.detail"
    : /^\/api\/workflows\/requeue\//.test(path) ? "workflow.requeue" : "workflow.manage";
  if (!hasWorkflowPermission(identity, permission)) return json({ error: "Governor permission required" }, 403);
  const store = new D1WorkflowStore(env.DB, identity.id);
  const engine = new WorkflowEngine(store);
  try {
    if (path === "/api/workflows/security" && request.method === "GET") return json(await getSecuritySummary(env,identity.id));
    if (path === "/api/workflows/history" && request.method === "GET") {
      const params = url.searchParams;
      if (["page", "pageSize", "limit", "cursor", "status", "module"].some((name) => params.getAll(name).length > 1) ||
          (params.has("limit") && params.has("pageSize"))) return json({ error: "Invalid history query" }, 400);
      const int = (name: string): number | undefined => {
        const value = params.get(name);
        if (value === null) return undefined;
        if (!/^\d{1,5}$/.test(value)) return NaN;
        return Number(value);
      };
      try {
        const requestedLimit = int("limit");
        const effectiveSize = requestedLimit === undefined ? int("pageSize") : Math.min(requestedLimit, 100);
        return json(await listWorkflowHistory(env.DB, { page: int("page"), pageSize: effectiveSize, cursor: params.get("cursor") ?? undefined,
          status: (params.get("status") ?? undefined) as WorkflowStatus | undefined, module: params.get("module") ?? undefined }, env.WORKFLOW_CURSOR_SIGNING_KEY));
      } catch (cause) {
        if (cause instanceof Error && (cause.message === "Invalid history query" || cause.message === "Invalid cursor")) return json({ error: cause.message }, 400);
        if (cause instanceof Error && cause.message === "Cursor signing is not configured") return json({ error: cause.message }, 503);
        throw cause;
      }
    }
    if (path === "/api/workflows" && request.method === "GET") {
      const params = url.searchParams;
      if (["limit", "cursor"].some((name) => params.getAll(name).length > 1)) return json({ error: "Invalid workflow query" }, 400);
      const rawLimit = params.get("limit");
      const limit = rawLimit === null ? 25 : /^\d{1,5}$/.test(rawLimit) ? Math.min(Number(rawLimit), 100) : NaN;
      try { return json(await listWorkflows(env.DB, limit, params.get("cursor") ?? undefined, env.WORKFLOW_CURSOR_SIGNING_KEY)); }
      catch (cause) {
        if (cause instanceof Error && (cause.message === "Invalid workflow query" || cause.message === "Invalid cursor")) return json({ error: cause.message }, 400);
        if (cause instanceof Error && cause.message === "Cursor signing is not configured") return json({ error: cause.message }, 503);
        throw cause;
      }
    }
    if ((path === "/api/workflows" || path === "/api/workflows/create") && request.method === "POST") {
      let body: Record<string, unknown>;
      try { body = await readObject(request); } catch { return json({ error: "Invalid request" }, 400); }
      const research = body.type === "research" && body.workflow === undefined;
      if (typeof body.name !== "string" || !body.name.trim() || body.name.length > 160 || body.module !== "max-sport" ||
          (body.type === "research" && body.workflow !== undefined) || (!research && body.workflow !== report.id) ||
          (body.autoExecute !== undefined && (typeof body.autoExecute !== "boolean" || !research)))
        return json({ error: "A name, supported module and workflow are required" }, 400);
      const autoExecute = body.autoExecute === true;
      const production = env.ENV?.toLowerCase() === "production" || env.ENVIRONMENT?.toLowerCase() === "production";
      const executionMode = env.RESEARCH_EXECUTION_MODE ?? "demonstration";
      if (autoExecute && production && (env.RESEARCH_RUNTIME_ENABLED !== "true" || !identity.sessionId))
        return json({ error: "Research execution is not enabled for this session" }, 503);
      if (autoExecute && executionMode !== "demonstration" && executionMode !== "research")
        return json({ error: "Invalid research execution configuration" }, 503);
      if (autoExecute && executionMode === "research" && !env.RESEARCH_SOURCE)
        return json({ error: "Research source service is not configured" }, 503);
      const requestId = request.headers.get("Idempotency-Key");
      if (((path === "/api/workflows" || autoExecute) && requestId === null) || (requestId !== null && !/^[\x21-\x7e]{8,255}$/.test(requestId)))
        return json({ error: "Invalid idempotency key" }, 400);
      const requestHash = requestId ? await sha256(JSON.stringify(body)) : undefined;
      const replay = async (): Promise<Response | null> => {
        if (!requestId) return null;
        const existing = await env.DB.prepare("SELECT workflow_id,request_hash FROM workflows WHERE created_by=? AND request_id=?")
          .bind(identity.id, requestId).first<{ workflow_id: string; request_hash: string }>();
        if (!existing) return null;
        if (existing.request_hash !== requestHash) return json({ error: "Idempotency key was used for a different request" }, 409);
        const result = await engine.get(existing.workflow_id);
        const job = autoExecute ? await env.DB.prepare("SELECT execution_mode FROM research_orchestration_jobs WHERE workflow_id=? AND actor=? AND request_key=?")
          .bind(existing.workflow_id, identity.id, requestId).first<{ execution_mode: string }>() : null;
        return result ? Response.json({ ...result, ...(job ? { executionMode: job.execution_mode } : {}), replayed: true, idempotencyKey: requestId }, { status: 200, headers: { "Cache-Control": "no-store", "Idempotency-Replayed": "true" } }) : null;
      };
      const previous = await replay();
      if (previous) {
        if (autoExecute) {
          const existing = await previous.clone().json() as { workflowId: string };
          const job = await env.DB.prepare("SELECT id FROM research_orchestration_jobs WHERE workflow_id=? AND actor=? AND request_key=?").bind(existing.workflowId, identity.id, requestId).first<{ id: string }>();
          if (job) ctx.waitUntil(processResearchStartup(env, job.id).catch(() => console.error("Research startup recovery is pending")));
        }
        return previous;
      }
      const now = new Date().toISOString();
      const workflow: Workflow = { workflowId: crypto.randomUUID(), name: body.name.trim(), module: "max-sport", status: "draft", progress: 0,
        ...(research ? { type: "research" as const } : {}),
        assignedIcvs: research ? [] : [...report.sequence], steps: research ? [] : report.sequence.map((id) => ({ id, name: id, assignedIcv: id, status: "pending" })),
        createdAt: now, createdBy: identity.id, correlationId: crypto.randomUUID() };
      if (research) {
        try { const created = await store.createQueuedResearch(workflow, requestId ?? undefined, requestHash,
            autoExecute ? { sessionId: identity.sessionId, mode: executionMode as "demonstration" | "research" } : undefined);
          if (autoExecute) {
            const job = await env.DB.prepare("SELECT id FROM research_orchestration_jobs WHERE workflow_id=? AND actor=? AND request_key=?").bind(created.workflowId, identity.id, requestId).first<{ id: string }>();
            if (job) ctx.waitUntil(processResearchStartup(env, job.id).catch(() => console.error("Research startup recovery is pending")));
          }
          return json(requestId ? { ...created, ...(autoExecute ? { executionMode } : {}), replayed: false, idempotencyKey: requestId } : created, 201); }
        catch (cause) { const concurrent = await replay(); if (concurrent) return concurrent; throw cause; }
      }
      try { await new WorkflowEngine(new D1WorkflowStore(env.DB, identity.id, undefined, requestId ?? undefined, requestHash)).register(workflow); }
      catch (cause) { const concurrent = await replay(); if (concurrent) return concurrent; throw cause; }
      return json(requestId ? { ...workflow, replayed: false, idempotencyKey: requestId } : workflow, 201);
    }
    const history = path.match(/^\/api\/workflows\/history\/([^/]+)$/);
    if (history && request.method === "GET") {
      const id = history[1]!;
      if (!validId(id)) return json({ error: "Invalid workflow ID" }, 400);
      const workflow = await engine.get(id);
      if (!workflow) return json({ error: "Workflow not found" }, 404);
      const events = await getWorkflowEvents(env.DB, id);
      return json({ workflow, transitions: events.items, hasMore: events.hasMore });
    }
    const action = path.match(/^\/api\/workflows\/(requeue|queue|cancel|archive)\/([^/]+)$/);
    if (action && request.method === "POST") {
      const [, operation, id] = action;
      if (!id || !validId(id)) return json({ error: "Invalid workflow ID" }, 400);
      const current = await engine.get(id);
      if (!current) return json({ error: "Workflow not found" }, 404);
      try {
        if (operation === "requeue") {
          let body: Record<string, unknown>;
          try { body = await readObject(request); } catch { return json({ error: "A requeue reason is required" }, 400); }
          if (typeof body.reason !== "string" || !body.reason.trim() || body.reason.length > 500) return json({ error: "A requeue reason of up to 500 characters is required" }, 400);
          await new WorkflowEngine(new D1WorkflowStore(env.DB, identity.id, body.reason.trim())).requeue(id);
        }
        else if (operation === "queue" && current.status === "draft") await engine.update(id, { status: "queued" });
        else if (operation === "cancel" && (current.status === "queued" || current.status === "running")) await engine.update(id, { status: "cancelled" });
        else if (operation === "archive" && (current.status === "completed" || current.status === "cancelled")) await engine.update(id, { status: "archived" });
        else return json({ error: "Action not allowed in current state" }, 409);
      } catch (cause) {
        if (cause instanceof Error && /Workflow changed concurrently|Invalid workflow transition|Terminal workflow|Only failed/.test(cause.message)) return json({ error: "Workflow state changed or action is not allowed" }, 409);
        throw cause;
      }
      return json({ success: true, workflowId: id, status: (await engine.get(id))?.status });
    }
    if (["/api/workflows", "/api/workflows/create", "/api/workflows/history", "/api/workflows/security"].includes(path) || history || action)
      return json({ error: "Method not allowed" }, 405);
    const detail = path.match(/^\/api\/workflows\/([^/]+)$/);
    if (detail && request.method === "GET") {
      const id = detail[1]!;
      if (!validId(id)) return json({ error: "Invalid workflow ID" }, 400);
      const workflow = await engine.get(id);
      return workflow ? json(workflow) : json({ error: "Workflow not found" }, 404);
    }
    return json({ error: "Workflow route not found" }, 404);
  } catch { return json({ error: "Workflow service is unavailable" }, 503); }
}
