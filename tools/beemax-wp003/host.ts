import type { Env } from "../../apps/worker/src/types";
import { staffIdentity } from "../../apps/worker/src/access";
import { handleProjectICV } from "../../apps/worker/src/project-icv-gateway";
import { readObject } from "../../apps/worker/src/customer-auth";
import { areaModel, dimensions, inputsFor, model, stepFor, type Evidence } from "./replay";

export type Plan = {
  id: string; conversation_id: string; owner: string; session_id: string; prompt: string;
  left_count: number; right_count: number; expires_at: number;
  state: string; project_id: string | null; evidence: string | null; message: string | null;
};
export type LocalEnv = Env & { WP003_LOCAL?: string; WP003_HOST?: string };

export const configured = (env: LocalEnv) =>
  env.WP003_LOCAL === "synthetic-crates-v1" && env.ENV === "wp003-local" && env.ENVIRONMENT === "wp003-local";

export async function currentGovernor(request: Request, env: LocalEnv, plan: Plan) {
  const identity = await staffIdentity(request, env);
  return identity?.role === "Governor" && identity.id === plan.owner && identity.sessionId === plan.session_id;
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
    const step = stepFor(plan.prompt,plan.left_count,plan.right_count,!!parent);
    if (!body || body.projectId !== plan.project_id || body.capability !== step.capability
      || body.icvId !== step.capability+"-icv" || body.task !== step.name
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
      if (parent) {
        // Review the one approved input by enumerating rows.
        let total = 0;
        for (let row=0;row<plan.right_count;row++) total += plan.left_count;
        if (parent.result.payload.text !== String(total)) throw new Error("Analysis mismatch");
        return {providerId:"workers-ai",output:{text:`Checked ${total} square metres`}};
      }
      if (area) return {providerId:"workers-ai",output:{text:String(plan.left_count * plan.right_count)}};
      return { providerId: "workers-ai", output: { text: String(plan.left_count + plan.right_count) } };
    });
  } } as unknown as Fetcher;
}
