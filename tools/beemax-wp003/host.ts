import type { Env } from "../../apps/worker/src/types";
import { staffIdentity } from "../../apps/worker/src/access";
import { handleProjectICV } from "../../apps/worker/src/project-icv-gateway";
import { readObject } from "../../apps/worker/src/customer-auth";
import { areaModel, dimensions, inputsFor, model, replay, unitFor, stepFor, type Evidence } from "./replay";

export type Plan = {
  id: string; conversation_id: string; owner: string; session_id: string; prompt: string;
  left_count: number; right_count: number; expires_at: number;
  state: string; project_id: string | null; evidence: string | null; message: string | null;
};
export type LocalEnv = Env & { WP003_LOCAL?: string; WP003_HOST?: string; CUSTODY?: Fetcher; BARRIER?: Fetcher };

export const configured = (env: LocalEnv) =>
  env.WP003_LOCAL === "synthetic-crates-v1" && env.ENV === "wp003-local" && env.ENVIRONMENT === "wp003-local";

export async function currentGovernor(request: Request, env: LocalEnv, plan: Plan) {
  const identity = await staffIdentity(request, env);
  return identity?.role === "Governor" && identity.id === plan.owner && identity.sessionId === plan.session_id;
}

// Only the process interruption harness supplies this binding. Never selected by HTTP input.
export async function barrier(env:LocalEnv, point:string) {
  if (env.BARRIER && !(await env.BARRIER.fetch("https://fault.internal/"+point)).ok)
    throw new Error("Interrupted at "+point);
}

/** An in-process binding closed over the approved scope, never a public HTTP route. */
export function resolveHost(env: LocalEnv, approval: Request, plan: Plan, ctx: ExecutionContext, parent?: Evidence) {
  if (!configured(env) || env.WP003_HOST !== "enabled" || !plan.project_id) return undefined;
  return { fetch: async (url: string, init: RequestInit) => {
    const dispatch = new Request(url, init);
    const unauthorized = () => Response.json({ error: "Host rejected the approved task scope" }, { status: 403 });
    if (dispatch.url !== "https://project-icv.internal/execute" || dispatch.method !== "POST"
      || !await currentGovernor(approval, env, plan)) return unauthorized();
    const body = await readObject(dispatch.clone()).catch(() => null);
    const area = dimensions(plan.prompt);
    const step = stepFor(plan.prompt,plan.left_count,plan.right_count,!!parent,!!parent?.parent);
    if (!body || body.projectId !== plan.project_id || body.capability !== step.capability
      || body.icvId !== unitFor(step.capability) || body.task !== step.name
      || JSON.stringify(body.reviewedInputs) !== JSON.stringify(inputsFor(parent))) return unauthorized();
    const checked = new Date().toISOString();
    const active = await env.DB.prepare(`SELECT s.lease_expires_at lease FROM orchestration_steps s
      JOIN icv_registry i ON i.id=s.icv_id AND i.supervisor='bemax' AND i.permissions='["read"]'
      JOIN orchestration_projects p ON p.id=s.project_id
      JOIN orchestration_starts g ON g.project_id=p.id AND g.actor=p.actor AND g.session_id=p.session_id
      JOIN wp003_plans q ON q.project_id=p.id AND q.owner=p.actor AND q.session_id=p.session_id
      WHERE q.id=? AND q.state='executing' AND q.expires_at>? AND p.actor=? AND p.session_id=?
      AND g.request_key=? AND s.id=? AND s.workflow_id=? AND s.assignment_id=?
      AND s.step_key=? AND s.icv_id=? AND s.status='running' AND q.prompt=? AND q.left_count=? AND q.right_count=? AND s.name=? AND s.lease_expires_at>? AND s.attempts=1`)
      .bind(plan.id, Date.now(), plan.owner, plan.session_id, "wp003-start-" + plan.id,
        body.stepId, body.workflowId, body.assignmentId,step.key,body.icvId,plan.prompt,plan.left_count,plan.right_count,body.task,checked).first<{lease:string}>();
    if (!active) return unauthorized();
    return handleProjectICV(dispatch, {
      ...env, PROJECT_ICV_PROVIDER_ID: "workers-ai", PROJECT_ICV_MODEL: area ? areaModel : model, PROJECT_ICV_EXECUTOR_ENABLED: "true",
    }, ctx, async () => {
      await env.DB.prepare(`INSERT INTO wp004_validation(step,proposal,host,scope,checked,lease,expiry)
        VALUES(?,?,'local-project-icv',?,?,?,?)`)
        .bind(body.stepId,plan.id,step.capability,checked,active.lease,plan.expires_at).run();
      await barrier(env,"running");
      let text:string;
      if (parent?.parent) {
        replay(parent);
        const match = /^Checked (\d+) square metres$/.exec(parent.result.payload.text);
        if (!match) throw new Error("Unverified input");
        text = `Report: ${plan.left_count} by ${plan.right_count} metres covers ${match[1]} square metres.`;
      } else if (parent) {
        let total = 0;
        for (let row=0;row<plan.right_count;row++) total += plan.left_count;
        if (parent.result.payload.text !== String(total)) throw new Error("Analysis mismatch");
        text = `Checked ${total} square metres`;
      } else {
        text = String(area ? plan.left_count * plan.right_count : plan.left_count + plan.right_count);
      }
      await barrier(env,"computed");
      const valid = await env.DB.prepare(`SELECT 1 FROM orchestration_steps s
        JOIN icv_registry i ON s.icv_id=i.id JOIN wp003_plans q ON q.project_id=s.project_id
        WHERE s.id=? AND i.id=? AND i.status='active' AND i.permissions='["read"]'
        AND s.status='running' AND s.lease_expires_at>? AND q.id=? AND q.state='executing' AND q.expires_at>?`)
        .bind(body.stepId,body.icvId,new Date().toISOString(),plan.id,Date.now()).first();
      if (!valid || !await currentGovernor(approval,env,plan)) throw new Error("Execution authority withdrawn");
      return {providerId:"workers-ai",output:{text}};
    });
  } } as unknown as Fetcher;
}
