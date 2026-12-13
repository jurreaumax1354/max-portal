import { parseSportsCommand, type SportsCommand } from "../../../../services/sports-orchestrator/commands.js";
import { invokeSportsCommand, sportsGameSnapshot } from "../bemax/sports-orchestrator.js";
import type { Env } from "../types.js";
import { staffIdentity } from "../access.js";
import { routeApi } from "./api.js";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const idPattern = /^[A-Za-z0-9_-]{1,120}$/;
const now = () => new Date().toISOString();
const hash = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))), (b) => b.toString(16).padStart(2, "0")).join("");

type ToolId = "sports.reconciliation" | "sports.evidence" | "sports.correct" | "sports.grades" | SportsCommand["toolId"] | "read.dashboard" | "read.workflows" | "read.icvs" | "read.approvals" | "read.workflow" | "read.icv" |
  "project.create" | "workflow.create" | "workflow.queue" | "workflow.cancel" | "workflow.requeue" |
  "icv.activate" | "icv.suspend" | "icv.archive" | "approval.approve" | "approval.reject" | "approval.override";
type Intent = { toolId: ToolId; input: Record<string, string> };
const exact = (input: unknown, keys: string[]): input is Record<string, string> => !!input && typeof input === "object" && !Array.isArray(input) && Object.keys(input).length === keys.length && keys.every((key) => typeof (input as Record<string, unknown>)[key] === "string");

/** Parse a deliberately bounded command grammar; model output is never accepted as executable intent. */
export function parseGovernorCommand(text: unknown): Intent | null {
  if (typeof text !== "string" || !text.trim() || text.length > 1000) return null;
  const sports = parseSportsCommand(text);
  if (sports) return sports;
  const command = text.trim().replace(/[.!?]+$/, "").trim();
  const cases: Array<[RegExp, (m: RegExpMatchArray) => Intent]> = [
    [/^(?:show|open) dashboard$/i, () => ({ toolId: "read.dashboard", input: {} })],
    [/^(?:list|show) workflows$/i, () => ({ toolId: "read.workflows", input: {} })],
    [/^(?:list|show) icvs$/i, () => ({ toolId: "read.icvs", input: {} })],
    [/^(?:list|show) approvals$/i, () => ({ toolId: "read.approvals", input: {} })],
    [/^show workflow ([A-Za-z0-9_-]{1,120})$/i, (m) => ({ toolId: "read.workflow", input: { id: m[1]! } })],
    [/^show icv ([A-Za-z0-9_-]{1,120})$/i, (m) => ({ toolId: "read.icv", input: { id: m[1]! } })],
    [/^create project\s*:\s*(.{1,160})$/i, (m) => ({ toolId: "project.create", input: { name: m[1]!.trim() } })],
    [/^create research workflow\s*:\s*(.{1,160})$/i, (m) => ({ toolId: "workflow.create", input: { name: m[1]!.trim() } })],
    [/^queue workflow ([A-Za-z0-9_-]{1,120})$/i, (m) => ({ toolId: "workflow.queue", input: { id: m[1]! } })],
    [/^cancel workflow ([A-Za-z0-9_-]{1,120})$/i, (m) => ({ toolId: "workflow.cancel", input: { id: m[1]! } })],
    [/^requeue workflow ([A-Za-z0-9_-]{1,120}) because (.{1,500})$/i, (m) => ({ toolId: "workflow.requeue", input: { id: m[1]!, reason: m[2]!.trim() } })],
    [/^(activate|suspend|archive) icv ([A-Za-z0-9_-]{1,120})$/i, (m) => ({ toolId: `icv.${m[1]!.toLowerCase()}` as ToolId, input: { id: m[2]! } })],
    [/^(approve|reject) approval ([A-Za-z0-9_-]{1,120})$/i, (m) => ({ toolId: `approval.${m[1]!.toLowerCase()}` as ToolId, input: { id: m[2]! } })],
    [/^override approval ([A-Za-z0-9_-]{1,120}) because (.{10,500})$/i, (m) => ({ toolId: "approval.override", input: { id: m[1]!, reason: m[2]!.trim() } })],
  ];
  for (const [pattern, build] of cases) { const match = command.match(pattern); if (match) return build(match); }
  return null;
}

function validateIntent(value: unknown): value is Intent {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const raw = value as Record<string, unknown>;
  const parsed = parseGovernorCommand(raw.command);
  return !!parsed && raw.toolId === parsed.toolId && exact(raw.input, Object.keys(parsed.input)) && Object.entries(parsed.input).every(([key, item]) => (raw.input as Record<string, string>)[key] === item);
}

const writeTools = new Set<ToolId>(["sports.simulate", "sports.predict", "project.create", "workflow.create", "workflow.queue", "workflow.cancel", "workflow.requeue", "icv.activate", "icv.suspend", "icv.archive", "approval.approve", "approval.reject", "approval.override"]);
function routeFor(intent: Intent): { path: string; method: string; body?: Record<string, unknown> } | null {
  const { toolId, input } = intent;
  if (toolId === "read.dashboard") return { path: "/api/dashboard", method: "GET" };
  if (toolId === "read.workflows") return { path: "/api/workflows?limit=50", method: "GET" };
  if (toolId === "read.icvs") return { path: "/api/registry/icvs?limit=50", method: "GET" };
  if (toolId === "read.approvals") return { path: "/api/approvals", method: "GET" };
  if (toolId === "read.workflow") return { path: `/api/workflows/${encodeURIComponent(input.id!)}`, method: "GET" };
  if (toolId === "read.icv") return { path: `/api/registry/icvs/${encodeURIComponent(input.id!)}`, method: "GET" };
  if (toolId === "project.create") return { path: "/api/projects", method: "POST", body: { name: input.name, module: "max-sport", steps: [
    { key: "research", name: `Research ${input.name}`, capability: "research", dependsOn: [] },
    { key: "analysis", name: `Analyze ${input.name}`, capability: "analysis", dependsOn: ["research"] },
    { key: "writing", name: `Write ${input.name}`, capability: "writing", dependsOn: ["analysis"] },
    { key: "review", name: `Review ${input.name}`, capability: "review", dependsOn: ["writing"] },
  ] } };
  if (toolId === "workflow.create") return { path: "/api/workflows", method: "POST", body: { type: "research", name: input.name, module: "max-sport" } };
  if (toolId.startsWith("workflow.")) return { path: `/api/workflows/${toolId.slice(9)}/${encodeURIComponent(input.id!)}`, method: "POST", ...(toolId === "workflow.requeue" ? { body: { reason: input.reason } } : {}) };
  if (toolId.startsWith("icv.")) return { path: `/api/registry/icvs/${encodeURIComponent(input.id!)}/${toolId.slice(4)}`, method: "POST" };
  if (toolId.startsWith("approval.")) return { path: `/api/approvals/${encodeURIComponent(input.id!)}/${toolId.slice(9)}`, method: "POST", ...(toolId === "approval.override" ? { body: { reason: input.reason } } : {}) };
  return null;
}

async function invoke(request: Request, env: Env, intent: Intent, proposalId?: string): Promise<Response> {
  if (intent.toolId.startsWith("sports.")) return invokeSportsCommand(env, intent as SportsCommand);
  const route = routeFor(intent);
  if (!route) return json({ error: "Command is not allowlisted" }, 400);
  const headers = new Headers({ Accept: "application/json" });
  const auth = request.headers.get("Authorization");
  if (auth) headers.set("Authorization", auth);
  const key = request.headers.get("Idempotency-Key") ?? (proposalId ? `bemax-command-${proposalId}` : null);
  if (key) headers.set("Idempotency-Key", key);
  if (route.body) { headers.set("Content-Type", "application/json"); }
  // Dispatch in-process while preserving the hostname used by the outer staff check.
  const internal = new Request(new URL(route.path, request.url), { method: route.method, headers, ...(route.body ? { body: JSON.stringify(route.body) } : {}) });
  return routeApi(internal, env, { waitUntil(promise: Promise<unknown>) { void promise.catch(() => undefined); } } as ExecutionContext);
}

async function currentSnapshot(request: Request, env: Env, intent: Intent): Promise<string> {
  if (intent.toolId === "sports.simulate" || intent.toolId === "sports.predict") return sportsGameSnapshot(env, intent as SportsCommand);
  if (intent.toolId.startsWith("workflow.") && intent.input.id) {
    const response = await invoke(request, env, { toolId: "read.workflow", input: { id: intent.input.id } });
    if (!response.ok) throw new Error("Workflow is unavailable for preview");
    const value = await response.json() as { status?: unknown; workflowId?: unknown };
    return JSON.stringify({ id: value.workflowId, status: value.status });
  }
  if (intent.toolId.startsWith("icv.") && intent.input.id) {
    const response = await invoke(request, env, { toolId: "read.icv", input: { id: intent.input.id } });
    if (!response.ok) throw new Error("ICV is unavailable for preview");
    const value = await response.json() as { id?: unknown; status?: unknown; updatedAt?: unknown };
    return JSON.stringify({ id: value.id, status: value.status, updatedAt: value.updatedAt });
  }
  if (intent.toolId.startsWith("approval.") && intent.input.id) {
    const response = await invoke(request, env, { toolId: "read.approvals", input: {} });
    if (!response.ok) throw new Error("Approval queue is unavailable for preview");
    const rows = await response.json() as Array<{ id?: unknown; status?: unknown }>;
    const approval = rows.find((row) => row.id === intent.input.id);
    if (!approval) throw new Error("Approval is not pending or does not exist");
    return JSON.stringify({ id: approval.id, status: approval.status });
  }
  return JSON.stringify({ kind: "new-resource", inputHash: await hash(JSON.stringify(intent.input)) });
}

function auditStatement(env: Env, actor: string, proposalId: string | null, toolId: string, event: string, detail: unknown, id = crypto.randomUUID()) {
  return env.DB.prepare("INSERT INTO bemax_command_events(id,proposal_id,actor_id,tool_id,event_type,details_json,created_at) VALUES(?,?,?,?,?,?,?)")
    .bind(id, proposalId, actor, toolId, event, JSON.stringify(detail), now());
}

async function audit(...args: Parameters<typeof auditStatement>) {
  await auditStatement(...args).run();
}

// Only the isolated D1 harness supplies this adapter. No request or deployed configuration enables it.
type LocalHistory = typeof import("../../../../services/sports-accuracy/history.js") & {
  publishedPage?: typeof import("../sports-scan.js").publishedPage;
  reconcileSports?: typeof import("../sports-reconciliation.js").reconcileSports;
  inspectEvidence?: (db: D1Database, id: string) => Promise<unknown>;
};
export async function bemaxCommandsApi(request: Request, env: Env, localHistory?: LocalHistory): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== "/api/bemax/commands/preview" && url.pathname !== "/api/bemax/commands/execute") return null;
  const identity = await staffIdentity(request, env);
  if (!identity) return json({ error: "Staff sign-in required" }, 401);
  if (identity.role !== "Governor") return json({ error: "Governor permission required" }, 403);
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let body: Record<string, unknown>;
  try { const parsed: unknown = await request.json(); if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Expected JSON object" }, 400); body = parsed as Record<string, unknown>; }
  catch { return json({ error: "Invalid JSON body" }, 400); }

  if (url.pathname.endsWith("/preview")) {
    if (Object.keys(body).length !== 1 || typeof body.command !== "string") return json({ error: "Expected only a command string" }, 400);
    const page = localHistory?.publishedPage && /^show sports reconciliation ([a-f0-9-]{36}) page ([1-9]\d{0,2})$/.exec(body.command);
    if (page && localHistory?.publishedPage) {
      try {
        const report = await localHistory.publishedPage(env.DB, page[1], Number(page[2]));
        await audit(env, identity.id, null, "sports.reconciliation", "read", { executionId: report.executionId, digest: report.digest, page: report.page });
        return json(report);
      } catch { return json({ error: "No verified published page" }, 409); }
    }
    if (body.command === "show sports reconciliation" && localHistory?.reconcileSports) {
      const report = await localHistory.reconcileSports(env.DB);
      await audit(env, identity.id, null, "sports.reconciliation", "read", { executionId: report.executionId, digest: report.digest });
      return json(report);
    }
    const evidence = localHistory?.inspectEvidence && /^show sports evidence ([\w-]{1,120})$/.exec(body.command);
    if (evidence && localHistory?.inspectEvidence) {
      try {
        const trace = await localHistory.inspectEvidence(env.DB, evidence[1]);
        await audit(env, identity.id, null, "sports.evidence", "read", { status: 200 });
        return json(trace);
      } catch { return json({ error: "Evidence unavailable or inconsistent" }, 409); }
    }
    const parsed = parseGovernorCommand(body.command) ?? localHistory?.parseHistoryCommand(body.command);
    if (!parsed) return json({ error: "Command is not supported. Use a listed read or explicit action command." }, 400);
    try {
      if (parsed.toolId !== "sports.correct" && !writeTools.has(parsed.toolId)) {
        const result = parsed.toolId === "sports.grades" && localHistory
          ? json(await localHistory.resultHistory(env.DB, parsed.input.gameId)) : await invoke(request, env, parsed);
        await audit(env, identity.id, null, parsed.toolId, "read", { status: result.status });
        return new Response(result.body, { status: result.status, headers: { "Content-Type": result.headers.get("Content-Type") ?? "application/json", "Cache-Control": "no-store" } });
      }
      const snapshot = parsed.toolId === "sports.correct" && localHistory
        ? JSON.stringify(await localHistory.correctionPlan(env.DB, parsed.input)) : await currentSnapshot(request, env, parsed);
      const id = crypto.randomUUID(); const created = now(); const expires = new Date(Date.now() + 5 * 60_000).toISOString();
      const inputJson = JSON.stringify(parsed.input); const inputHash = await hash(inputJson);
      await env.DB.prepare("INSERT INTO bemax_command_proposals(id,actor_id,tool_id,input_json,input_hash,snapshot_json,status,expires_at,created_at,updated_at) VALUES(?,?,?,?,?,?,'pending',?,?,?)")
        .bind(id, identity.id, parsed.toolId, inputJson, inputHash, snapshot, expires, created, created).run();
      await audit(env, identity.id, id, parsed.toolId, "proposed", { expiresAt: expires, snapshot });
      return json({ proposalId: id, toolId: parsed.toolId, input: parsed.input, preview: parsed.toolId === "sports.correct" ? "Confirm this historical result correction and replacement grades." : parsed.toolId.startsWith("sports.") ? "This creates a stored, synthetic baseline result. Confirm to proceed." : "This action will use the existing Portal-OS1 operation. Confirm to proceed.", expiresAt: expires, snapshot }, 201);
    } catch (error) { return json({ error: error instanceof Error ? error.message : "Unable to preview command" }, 409); }
  }

  if (Object.keys(body).sort().join(",") !== "confirmation,proposalId" || body.confirmation !== true || typeof body.proposalId !== "string" || !idPattern.test(body.proposalId)) return json({ error: "Explicit confirmation and a valid proposalId are required" }, 400);
  const proposal = await env.DB.prepare("SELECT id,actor_id,tool_id,input_json,input_hash,snapshot_json,status,expires_at,result_json FROM bemax_command_proposals WHERE id=?")
    .bind(body.proposalId).first<{ id: string; actor_id: string; tool_id: string; input_json: string; input_hash: string; snapshot_json: string; status: string; expires_at: string; result_json: string | null }>();
  if (!proposal || proposal.actor_id !== identity.id) return json({ error: "Proposal not found" }, 404);
  if (proposal.tool_id === "sports.correct" && !localHistory) return json({ error: "Command is unavailable" }, 409);
  if (proposal.status === "completed" && proposal.result_json) return json({ result: JSON.parse(proposal.result_json), replayed: true });
  if (proposal.status !== "pending") return json({ error: "Proposal is no longer executable", status: proposal.status }, 409);
  if (Date.parse(proposal.expires_at) <= Date.now()) {
    await env.DB.prepare("UPDATE bemax_command_proposals SET status='expired',updated_at=? WHERE id=? AND status='pending'").bind(now(), proposal.id).run();
    return json({ error: "Proposal expired; preview the command again" }, 409);
  }
  const intent = { toolId: proposal.tool_id as ToolId, input: JSON.parse(proposal.input_json) as Record<string, string> };
  const correction = intent.toolId === "sports.correct" && localHistory;
  if (await hash(proposal.input_json) !== proposal.input_hash || (!correction && !writeTools.has(intent.toolId))) return json({ error: "Proposal integrity check failed" }, 409);
  try {
    if (correction) {
      const plan = await correction.correctionPlan(env.DB, intent.input);
      if (JSON.stringify(plan) !== proposal.snapshot_json) return json({ error: "Correction target changed" }, 409);
      const confirmationId = crypto.randomUUID();
      const at = now();
      const payload = { status: 200, body: { resultId: intent.input.resultId, revision: plan.revision, proposalId: proposal.id } };
      // Include the proposal claim, audit events, domain writes and replay receipt in one rollback boundary.
      await env.DB.batch([
        env.DB.prepare(`UPDATE bemax_command_proposals SET status='executing',updated_at=?
          WHERE id=? AND actor_id=? AND status='pending' AND expires_at>? AND input_hash=? AND snapshot_json=?`)
          .bind(at, proposal.id, identity.id, at, proposal.input_hash, proposal.snapshot_json),
        auditStatement(env, identity.id, proposal.id, intent.toolId, "confirmed", {snapshot: proposal.snapshot_json}, confirmationId),
        ...correction.correctionWrites(env.DB, intent.input, plan, {proposalId:proposal.id, actor:identity.id, confirmationId, hash:proposal.input_hash, at}),
        env.DB.prepare("UPDATE bemax_command_proposals SET status='completed',result_json=?,updated_at=? WHERE id=? AND status='executing'")
          .bind(JSON.stringify(payload), at, proposal.id),
        auditStatement(env, identity.id, proposal.id, intent.toolId, "completed", payload),
      ]);
      return json({ result: payload, replayed: false });
    }
    if (await currentSnapshot(request, env, intent) !== proposal.snapshot_json) return json({ error: "Target changed since preview; request a fresh preview" }, 409);
  } catch (error) { return json({ error: error instanceof Error ? error.message : "Unable to revalidate target" }, 409); }
  const claim = await env.DB.prepare("UPDATE bemax_command_proposals SET status='executing',updated_at=? WHERE id=? AND actor_id=? AND status='pending'").bind(now(), proposal.id, identity.id).run();
  if (claim.meta.changes !== 1) return json({ error: "Proposal was already claimed" }, 409);
  await audit(env, identity.id, proposal.id, intent.toolId, "confirmed", { snapshot: proposal.snapshot_json });
  try {
    const result = await invoke(request, env, intent, proposal.id);
    const payload = { status: result.status, body: await result.json().catch(() => null) };
    const complete = result.ok;
    await env.DB.prepare("UPDATE bemax_command_proposals SET status=?,result_json=?,updated_at=? WHERE id=? AND status='executing'")
      .bind(complete ? "completed" : "failed", JSON.stringify(payload), now(), proposal.id).run();
    await audit(env, identity.id, proposal.id, intent.toolId, complete ? "completed" : "failed", payload);
    return json({ result: payload, replayed: false }, complete ? 200 : result.status);
  } catch (error) {
    const detail = { error: error instanceof Error ? error.message : "Execution outcome unknown" };
    await env.DB.prepare("UPDATE bemax_command_proposals SET status='failed',result_json=?,updated_at=? WHERE id=? AND status='executing'").bind(JSON.stringify(detail), now(), proposal.id).run();
    await audit(env, identity.id, proposal.id, intent.toolId, "failed", detail);
    return json({ error: "Command failed; inspect operation state before retrying", detail }, 503);
  }
}
