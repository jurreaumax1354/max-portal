import { sha256, type StaffIdentity } from "../access.js";
import { type Env } from "../types.js";
import { workflowsApi } from "./workflows.js";
import { executionContracts, type Phase } from "../../../../icvs/mii-space-execution.js";

export async function researchDemonstrationBlocker(env: Env): Promise<string | null> {
  if ((env.RESEARCH_EXECUTION_MODE ?? "demonstration") !== "demonstration")
    return "The configured research runtime is not in demonstration mode.";
  try {
    const configured = await env.DB.prepare(`SELECT 1 FROM icv_registry i JOIN capability_registry c ON c.default_icv_id=i.id
      WHERE i.id='research-icv' AND i.role='research' AND i.status='active' AND c.capability_name='research'`).first();
    return configured ? null : "An active research ICV and its canonical capability registration are required.";
  } catch { return "The local ICV or capability registry is unavailable."; }
}

export async function executeResearchDemonstration(request: Request, env: Env, ctx: ExecutionContext,
  actor: StaffIdentity, runId: string, requirementId: string, authorised: boolean) {
  const key = "mii-research-demo:" + await sha256(JSON.stringify([runId, requirementId]));
  const base = { target: "MAX-SPORTS", adapter: executionContracts["research-demonstration"].adapter };
  const inspect = () => env.DB.prepare(`SELECT w.workflow_id AS workflowId,w.status AS workflowState,
    j.status AS jobState,j.failure_code AS failureCode,j.execution_mode AS mode,
    e.id AS executionId,e.status AS executionState,r.result_id AS resultId
    FROM workflows w JOIN research_orchestration_jobs j
      ON j.workflow_id=w.workflow_id AND j.actor=w.created_by AND j.request_key=w.request_id
    LEFT JOIN research_executions e ON e.workflow_id=w.workflow_id AND e.actor=j.actor AND e.execution_mode='demonstration'
    LEFT JOIN workflow_results r ON r.workflow_id=w.workflow_id AND r.execution_id=e.id AND r.actor=e.actor
      AND r.assignment_id=e.assignment_id AND r.origin='demonstration' AND r.icv_id='research-icv'
      AND json_extract(r.payload,'$.demonstration')=1
    WHERE w.created_by=? AND w.request_id=? AND w.module_name='max-sport'`).bind(actor.id, key).first<{
      workflowId: string; workflowState: string; jobState: string; failureCode: string | null; mode: string;
      executionId: string | null; executionState: string | null; resultId: string | null;
    }>();
  let observed = await inspect();
  if (observed && observed.mode !== "demonstration")
    return { phase: "blocked" as const, evidence: "The existing job is outside the approved demonstration mode.", execution: base };

  let dispatched = false;
  // The workflow endpoint owns dispatch and leased startup. A resume may
  // replay the same key, not create a replacement job or call a provider.
  if (!observed || observed.jobState === "pending" || observed.jobState === "running") {
    if (!authorised && !observed)
      return { phase: "blocked" as const, evidence: "Explicit local-write and MAX-SPORTS demonstration consent is required.", execution: base };
    if (authorised) {
      const blocker = await researchDemonstrationBlocker(env);
      if (blocker && !observed) return { phase: "blocked" as const, evidence: blocker, execution: base };
      if (!blocker) {
        const headers = new Headers(request.headers);
        headers.set("Content-Type", "application/json");
        headers.set("Idempotency-Key", key);
        const body = JSON.stringify({ name: "MII local research demonstration", module: "max-sport", type: "research", autoExecute: true });
        const response = await workflowsApi(new Request(new URL("/api/workflows", request.url), { method: "POST", headers, body }), env, ctx);
        observed = await inspect();
        if (!response?.ok && !observed)
          return { phase: "failed" as const, evidence: "The governed workflow endpoint did not accept the request.", execution: base };
        dispatched = response?.status === 201;
      }
    }
  }
  if (!observed)
    return { phase: "failed" as const, evidence: "No owner-scoped demonstration job receipt was found.", execution: base };
  const execution = { ...base, workflowId: observed.workflowId, ...(observed.executionId && { executionId: observed.executionId }) };
  if (observed.mode !== "demonstration") return { phase: "blocked" as const, evidence: "Demonstration scope could not be verified.", execution };
  if (observed.jobState === "completed" && observed.executionState === "completed" && observed.resultId)
    return { phase: "completed" as const, evidence: "Verified the stored research ICV demonstration result. No research or provider call was performed.",
      ref: observed.resultId, execution, dispatched };
  if (observed.jobState === "failed" || observed.executionState === "failed" || observed.workflowState === "cancelled" ||
      observed.jobState === "completed")
    return { phase: "failed" as const, evidence: "The workflow failed, was cancelled, or lacks a matching demonstration receipt" +
      (observed.failureCode ? " (" + observed.failureCode + ")." : "."), execution, dispatched };
  const phase: Phase = observed.jobState === "pending" ? "queued" : "executing";
  return { phase, evidence: "The governed demonstration is " + phase + ". Resume to reconcile its stored result; queueing is not completion.", execution, dispatched };
}
