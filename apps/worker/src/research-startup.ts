import { allowsUnboundFixture } from "./session-write.js";
import { authorityEvent } from "./research-authority.js";
import { sha256, staffStillConfigured } from "./access.js";
import { runResearchExecution, type ResearchExecution } from "./research-execution.js";
import type { Env } from "./types.js";

type StartupJob = { id: string; workflow_id: string; actor: string; session_id: string | null; stage: "resolve" | "assign" | "accept" | "execute";
  retry_count: number; lease_token: string; execution_mode: "demonstration" | "research" };
const dbNow = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const liveSession = "(j.session_id IS NULL OR EXISTS (SELECT 1 FROM staff_sessions s WHERE s.id=j.session_id AND s.user_id=j.actor AND s.role='Governor' AND s.revoked_at IS NULL AND s.expires_at>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)))";
const owned = `j.id=? AND j.status='running' AND j.lease_token=? AND j.lease_until>${dbNow} AND ${liveSession}`;

async function authorized(env: Env, job: StartupJob): Promise<boolean> {
  const production = env.ENV?.toLowerCase() === "production" || env.ENVIRONMENT?.toLowerCase() === "production";
  if (production && (!job.session_id || env.RESEARCH_RUNTIME_ENABLED !== "true")) return false;
  if (!staffStillConfigured(job.actor, "Governor", new Request(production ? "https://portal.internal/" : "http://localhost/"), env)) return false;
  if (!job.session_id) return allowsUnboundFixture(env);
  return !!await env.DB.prepare("SELECT id FROM staff_sessions WHERE id=? AND user_id=? AND role='Governor' AND revoked_at IS NULL AND expires_at>?")
    .bind(job.session_id, job.actor, Date.now()).first();
}
async function finishFailure(env: Env, job: StartupJob, code: string) {
  await env.DB.prepare(`UPDATE research_orchestration_jobs SET status='failed',failure_code=?,updated_at=?,lease_token=NULL,lease_until=NULL
    WHERE id=? AND status='running' AND lease_token=? AND lease_until>${dbNow}`)
    .bind(code, new Date().toISOString(), job.id, job.lease_token).run();
}
async function retryFailure(env: Env, job: StartupJob) {
  const attempts = job.retry_count + 1, now = new Date();
  if (attempts >= 3) return finishFailure(env, job, "RUNTIME_005");
  const next = new Date(now.getTime() + [5_000, 15_000][attempts - 1]!).toISOString();
  await env.DB.prepare(`UPDATE research_orchestration_jobs SET status='pending',retry_count=?,next_attempt_at=?,updated_at=?,lease_token=NULL,lease_until=NULL
    WHERE id=? AND status='running' AND lease_token=? AND lease_until>${dbNow}`)
    .bind(attempts, next, now.toISOString(), job.id, job.lease_token).run();
}

/** Processes one explicitly requested workflow. Every mutation is fenced by the job lease and live session. */
export async function processResearchStartup(env: Env, jobId: string): Promise<void> {
  const now = new Date(), token = crypto.randomUUID();
  const job = await env.DB.prepare(`UPDATE research_orchestration_jobs SET status='running',lease_token=?,lease_until=?,updated_at=?,
    retry_count=retry_count+CASE WHEN status='running' THEN 1 ELSE 0 END
    WHERE id=? AND ((status='pending' AND next_attempt_at<=?) OR (status='running' AND lease_until<=?))
    RETURNING id,workflow_id,actor,session_id,stage,retry_count,lease_token,execution_mode`)
    .bind(token, new Date(now.getTime() + 120_000).toISOString(), now.toISOString(), jobId, now.toISOString(), now.toISOString()).first<StartupJob>();
  if (!job) return;
  try {
    if (job.retry_count >= 3) { await finishFailure(env, job, "RUNTIME_005"); return; }
    while (true) {
      if (!await authorized(env, job)) { await finishFailure(env, job, "AUTH_004"); return; }
      const updated = new Date().toISOString();
      if (job.stage === "resolve") {
        const results = await env.DB.batch([
          env.DB.prepare(`INSERT INTO research_resolutions(workflow_id,capability,icv_id,resolved_at,actor,request_id)
            SELECT j.workflow_id,'research','research-icv',?,j.actor,? FROM research_orchestration_jobs j
            JOIN workflows w ON w.workflow_id=j.workflow_id JOIN icv_registry i ON i.id='research-icv'
            WHERE ${owned} AND j.stage='resolve' AND w.status='queued' AND i.status='active' AND i.role='research'
              AND NOT EXISTS (SELECT 1 FROM research_resolutions r WHERE r.workflow_id=j.workflow_id)`)
            .bind(updated, `startup-${job.id}-resolve`, job.id, token),
          env.DB.prepare(`UPDATE research_orchestration_jobs AS j SET stage='assign',retry_count=0,updated_at=?
            WHERE ${owned} AND j.stage='resolve' AND EXISTS (SELECT 1 FROM research_resolutions r WHERE r.workflow_id=j.workflow_id AND r.icv_id='research-icv') RETURNING id`)
            .bind(updated, job.id, token),
        ]);
        if (!results[1]?.results.length) {
          const icv = await env.DB.prepare("SELECT status FROM icv_registry WHERE id='research-icv'").first<{ status: string }>();
          if (!icv || icv.status !== "active") { await finishFailure(env, job, icv?.status === "archived" ? "ICV_003" : "ICV_001"); return; }
          throw new Error("Resolution unavailable");
        }
        job.stage = "assign"; job.retry_count = 0;
      } else if (job.stage === "assign") {
        const results = await env.DB.batch([
          env.DB.prepare(`INSERT INTO icv_assignments(id,workflow_id,icv_id,status,assigned_by,assigned_at,request_id,request_hash,reason)
            SELECT ?,j.workflow_id,'research-icv','assigned',j.actor,?,?,?,'Explicit research request' FROM research_orchestration_jobs j
            JOIN workflows w ON w.workflow_id=j.workflow_id JOIN icv_registry i ON i.id='research-icv'
            WHERE ${owned} AND j.stage='assign' AND w.status='queued' AND i.status='active'
              AND NOT EXISTS (SELECT 1 FROM icv_assignments a WHERE a.workflow_id=j.workflow_id AND a.status IN ('assigned','accepted','running','completed'))`)
            .bind(crypto.randomUUID(), updated, `startup-${job.id}-assign`, `startup-${job.id}`, job.id, token),
          env.DB.prepare(`UPDATE research_orchestration_jobs AS j SET stage='accept',retry_count=0,updated_at=? WHERE ${owned} AND j.stage='assign'
            AND EXISTS (SELECT 1 FROM icv_assignments a WHERE a.workflow_id=j.workflow_id AND a.icv_id='research-icv' AND a.status IN ('assigned','accepted','running')) RETURNING id`)
            .bind(updated, job.id, token),
        ]);
        if (!results[1]?.results.length) throw new Error("Assignment unavailable");
        job.stage = "accept"; job.retry_count = 0;
      } else if (job.stage === "accept") {
        const results = await env.DB.batch([
          env.DB.prepare(`INSERT INTO research_acceptances(assignment_id,actor,accepted_at,request_id)
            SELECT a.id,j.actor,?,? FROM research_orchestration_jobs j JOIN icv_assignments a ON a.workflow_id=j.workflow_id AND a.icv_id='research-icv'
            WHERE ${owned} AND j.stage='accept' AND a.status='assigned' AND NOT EXISTS (SELECT 1 FROM research_acceptances ac WHERE ac.assignment_id=a.id)`)
            .bind(updated, `startup-${job.id}-accept`, job.id, token),
          env.DB.prepare(`UPDATE research_orchestration_jobs AS j SET stage='execute',retry_count=0,updated_at=? WHERE ${owned} AND j.stage='accept'
            AND EXISTS (SELECT 1 FROM icv_assignments a WHERE a.workflow_id=j.workflow_id AND a.icv_id='research-icv' AND a.status IN ('accepted','running')) RETURNING id`)
            .bind(updated, job.id, token),
        ]);
        if (!results[1]?.results.length) throw new Error("Acceptance unavailable");
        job.stage = "execute"; job.retry_count = 0;
      } else {
        if (job.execution_mode === "research" && !env.RESEARCH_SOURCE) throw new Error("Source service unavailable");
        const executionId = crypto.randomUUID(), owner = crypto.randomUUID();
        const expiry = new Date(Date.now() + 300_000).toISOString();
        const results = await env.DB.batch([
          env.DB.prepare(`INSERT INTO research_executions(id,assignment_id,workflow_id,actor,request_id,status,started_at,expires_at,lease_owner,lease_acquired_at,lease_expires_at,execution_mode)
            SELECT ?,a.id,j.workflow_id,j.actor,?,'running',?,?,?,?,?,j.execution_mode FROM research_orchestration_jobs j
            JOIN icv_assignments a ON a.workflow_id=j.workflow_id AND a.icv_id='research-icv'
            WHERE ${owned} AND j.stage='execute' AND a.status='accepted'
              AND NOT EXISTS (SELECT 1 FROM research_executions e WHERE e.assignment_id=a.id)
            RETURNING id,assignment_id,workflow_id,actor,request_id,status,started_at,retry_count,lease_owner,execution_mode`)
            .bind(executionId, `startup-${job.id}-execute`, updated, expiry, owner, updated, expiry, job.id, token),
          authorityEvent(env.DB, executionId, job.session_id, await sha256(owner)),
          env.DB.prepare(`UPDATE research_orchestration_jobs AS j SET status='started',updated_at=?,lease_token=NULL,lease_until=NULL
            WHERE ${owned} AND j.stage='execute' AND EXISTS (SELECT 1 FROM research_executions e WHERE e.workflow_id=j.workflow_id AND e.status IN ('running','completed')) RETURNING id`)
            .bind(updated, job.id, token),
        ]);
        if (!results[2]?.results.length) throw new Error("Execution unavailable");
        const execution = results[0]?.results[0] as ResearchExecution | undefined;
        if (execution) await runResearchExecution(env.DB, execution, env.RESEARCH_SOURCE, !allowsUnboundFixture(env));
        return;
      }
    }
  } catch {
    if (!await authorized(env, job)) await finishFailure(env, job, "AUTH_004");
    else {
      const workflow = await env.DB.prepare("SELECT status FROM workflows WHERE workflow_id=?").bind(job.workflow_id).first<{ status: string }>();
      const icv = await env.DB.prepare("SELECT status FROM icv_registry WHERE id='research-icv'").first<{ status: string }>();
      if (!workflow || !["queued", "running"].includes(workflow.status)) await finishFailure(env, job, "WF_001");
      else if (!icv || icv.status !== "active") await finishFailure(env, job, icv?.status === "archived" ? "ICV_003" : "ICV_001");
      else await retryFailure(env, job);
    }
  }
}

/** Scheduled invocations recover pending jobs and leases left by interrupted Workers. */
export async function recoverResearchStartups(env: Env): Promise<void> {
  const now = new Date().toISOString();
  const jobs = await env.DB.prepare(`SELECT id FROM research_orchestration_jobs WHERE
    (status='pending' AND next_attempt_at<=?) OR (status='running' AND lease_until<=?) ORDER BY next_attempt_at LIMIT 20`)
    .bind(now, now).all<{ id: string }>();
  for (const job of jobs.results) await processResearchStartup(env, job.id);
}
