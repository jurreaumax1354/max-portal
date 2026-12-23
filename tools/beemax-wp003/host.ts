import type { Env } from "../../apps/worker/src/types";
import { staffIdentity } from "../../apps/worker/src/access";
import { handleProjectICV } from "../../apps/worker/src/project-icv-gateway";
import { readObject } from "../../apps/worker/src/customer-auth";
import { model, taskFor } from "./replay";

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
export function resolveHost(env: LocalEnv, approval: Request, plan: Plan, ctx: ExecutionContext) {
  if (!configured(env) || env.WP003_HOST !== "enabled" || !plan.project_id) return undefined;
  return { fetch: async (url: string, init: RequestInit) => {
    const dispatch = new Request(url, init);
    const unauthorized = () => Response.json({ error: "Host rejected the approved task scope" }, { status: 403 });
    if (dispatch.url !== "https://project-icv.internal/execute" || dispatch.method !== "POST"
      || !await currentGovernor(approval, env, plan)) return unauthorized();
    const body = await readObject(dispatch.clone()).catch(() => null);
    if (!body || body.projectId !== plan.project_id || body.capability !== "analysis"
      || body.icvId !== "analysis-icv" || body.task !== taskFor(plan.left_count, plan.right_count)
      || !Array.isArray(body.reviewedInputs) || body.reviewedInputs.length !== 0) return unauthorized();
    const active = await env.DB.prepare(`SELECT s.id FROM orchestration_steps s
      JOIN orchestration_projects p ON p.id=s.project_id
      JOIN orchestration_starts g ON g.project_id=p.id AND g.actor=p.actor AND g.session_id=p.session_id
      JOIN wp003_plans q ON q.project_id=p.id AND q.owner=p.actor AND q.session_id=p.session_id
      WHERE q.id=? AND q.state='executing' AND q.expires_at>? AND p.actor=? AND p.session_id=?
      AND g.request_key=? AND s.id=? AND s.workflow_id=? AND s.assignment_id=?
      AND s.step_key='sum' AND s.name=? AND s.lease_expires_at>? AND s.attempts=1`)
      .bind(plan.id, Date.now(), plan.owner, plan.session_id, "wp003-start-" + plan.id,
        body.stepId, body.workflowId, body.assignmentId, body.task, new Date().toISOString()).first();
    if (!active) return unauthorized();
    return handleProjectICV(dispatch, {
      ...env, PROJECT_ICV_PROVIDER_ID: "workers-ai", PROJECT_ICV_MODEL: model, PROJECT_ICV_EXECUTOR_ENABLED: "true",
    }, ctx, async () => {
      // This is the bounded Analysis ICV fixture. No inference client can be reached.
      return { providerId: "workers-ai", output: { text: String(plan.left_count + plan.right_count) } };
    });
  } } as unknown as Fetcher;
}
