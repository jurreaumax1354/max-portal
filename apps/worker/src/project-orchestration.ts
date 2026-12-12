import { allowsUnboundFixture } from "./session-write.js";
import { parseDiscovery } from "./max-layer-discovery.js";
import { staffStillConfigured } from "./access.js";
import { boundedJson } from "./bemax/web/search.js";
import { BoundResearchSourceAdapter, ResearchSourceError } from "./research-source.js";
import type { Env } from "./types.js";

type Project = { id: string; actor: string; session_id: string | null; status: string };
type Step = { id: string; project_id: string; workflow_id: string; assignment_id: string; icv_id: string; capability: string; step_key: string; name: string; attempts: number; lease_owner: string };
const liveSession = `(p.session_id IS NULL OR EXISTS (SELECT 1 FROM staff_sessions session WHERE session.id=p.session_id AND session.user_id=p.actor
  AND session.role='Governor' AND session.revoked_at IS NULL AND session.expires_at>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)))`;
const activeCapability = `EXISTS (SELECT 1 FROM capability_registry c JOIN icv_registry i ON i.id=c.default_icv_id
  WHERE c.capability_name=s.capability AND i.id=s.icv_id AND i.role=s.capability AND i.status='active')`;
const readyDependencies = `NOT EXISTS (SELECT 1 FROM orchestration_dependencies d JOIN orchestration_steps dep ON dep.id=d.depends_on
  WHERE d.step_id=s.id AND dep.status!='completed')`;

async function authorized(env: Env, project: Project): Promise<boolean> {
  const production = env.ENV?.toLowerCase() === "production" || env.ENVIRONMENT?.toLowerCase() === "production";
  if (production && (!project.session_id || env.PROJECT_ORCHESTRATION_ENABLED !== "true")) return false;
  if (!staffStillConfigured(project.actor, "Governor", new Request(production ? "https://portal.internal/" : "http://localhost/"), env)) return false;
  if (!project.session_id) return allowsUnboundFixture(env);
  return !!await env.DB.prepare("SELECT id FROM staff_sessions WHERE id=? AND user_id=? AND role='Governor' AND revoked_at IS NULL AND expires_at>?")
    .bind(project.session_id, project.actor, Date.now()).first();
}

const liveProject = `EXISTS (SELECT 1 FROM orchestration_projects p WHERE p.id=s.project_id AND p.status='running' AND p.session_id IS ? AND ${liveSession})`;
async function failOwned(env: Env, step: Step, code: string, project: Project): Promise<void> {
  const now = new Date().toISOString();
  await env.DB.prepare(`UPDATE orchestration_steps AS s SET status='failed',failure_code=?,updated_at=?,lease_owner=NULL,lease_expires_at=NULL
    WHERE id=? AND status='running' AND lease_owner=? AND lease_expires_at>max(?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) AND ${liveProject}`).bind(code, now, step.id, step.lease_owner, now, project.session_id).run();
}

/** A trusted adapter must deduplicate by step id. Its outputs remain unapproved until reviewed. */
async function executeStep(env: Env, step: Step): Promise<{ summary: string; payload: unknown }> {
  const discoveryProject = (step.step_key === "research" || step.step_key === "discovery") &&
    await env.DB.prepare("SELECT 1 FROM orchestration_max_layer WHERE project_id=?").bind(step.project_id).first();
  if (step.capability === "research") {
    if (!env.RESEARCH_SOURCE) throw new ResearchSourceError("SOURCE_NOT_CONFIGURED", false);
    let query = step.name;
    if (discoveryProject) {
      const parent = await env.DB.prepare(`SELECT r.payload FROM orchestration_dependencies d
        JOIN orchestration_steps s ON s.id=d.depends_on JOIN orchestration_results r ON r.step_id=s.id
        WHERE d.step_id=? AND s.step_key='discovery' AND s.status='completed'`).bind(step.id).first<{payload:string}>();
      const discovery = parent && parseDiscovery(JSON.parse(parent.payload).discovery);
      if (!discovery) throw new ResearchSourceError("INVALID_DISCOVERY_HANDOFF", false);
      query = discovery.question;
    }
    const adapter = new BoundResearchSourceAdapter(env.RESEARCH_SOURCE, query);
    const result = await adapter.summarize(await adapter.search(query));
    return { summary: result.summary, payload: result };
  }
  if (!env.PROJECT_ICV_EXECUTOR) throw new ResearchSourceError("EXECUTOR_NOT_CONFIGURED", false);
  const parents = await env.DB.prepare(`SELECT dep.step_key AS stepKey,r.summary,r.payload FROM orchestration_dependencies d
    JOIN orchestration_steps dep ON dep.id=d.depends_on JOIN orchestration_results r ON r.step_id=dep.id
    WHERE d.step_id=? AND dep.status='completed' ORDER BY dep.step_key`).bind(step.id).all<{ stepKey: string; summary: string; payload: string }>();
  let response: Response;
  try { response = await env.PROJECT_ICV_EXECUTOR.fetch("https://project-icv.internal/execute", {
    method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": step.id },
    body: JSON.stringify({ projectId: step.project_id, stepId: step.id, workflowId: step.workflow_id, assignmentId: step.assignment_id,
      icvId: step.icv_id, capability: step.capability, task: step.name,
      reviewedInputs: parents.results.map((row) => ({ ...row, payload: JSON.parse(row.payload) })) }), signal: AbortSignal.timeout(20000),
  }); } catch { throw new ResearchSourceError("EXECUTOR_UNAVAILABLE", true); }
  if (response.status === 202) throw new ResearchSourceError("EXECUTOR_PENDING", true);
  if (!response.ok) throw new ResearchSourceError("EXECUTOR_UNAVAILABLE", response.status === 429 || response.status >= 500);
  let data: unknown;
  try { data = await boundedJson(response, 65536); } catch { throw new ResearchSourceError("INVALID_EXECUTOR_RESPONSE", false); }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ResearchSourceError("INVALID_EXECUTOR_RESPONSE", false);
  const result = data as Record<string, unknown>;
  if (result.projectId !== step.project_id || result.stepId !== step.id || result.assignmentId !== step.assignment_id || result.icvId !== step.icv_id ||
      typeof result.summary !== "string" || !result.summary.trim() || result.summary.length > 4000 ||
      !result.payload || typeof result.payload !== "object" || Array.isArray(result.payload)) throw new ResearchSourceError("INVALID_EXECUTOR_RESPONSE", false);
  if (step.step_key === "discovery" && discoveryProject && !parseDiscovery((result.payload as Record<string, unknown>).discovery))
    throw new ResearchSourceError("INVALID_DISCOVERY_HANDOFF", false);
  return { summary: result.summary.trim(), payload: result.payload };
}

/** Claim and commit are fenced by a unique lease; expired work can be reclaimed after a restart. */
export async function processProject(env: Env, projectId: string): Promise<void> {
  const project = await env.DB.prepare("SELECT id,actor,session_id,status FROM orchestration_projects WHERE id=?").bind(projectId).first<Project>();
  if (!project || project.status !== "running") return;
  if (!await authorized(env, project)) {
    await env.DB.prepare("UPDATE orchestration_projects SET status='paused',updated_at=? WHERE id=? AND status='running' AND session_id IS ?")
      .bind(new Date().toISOString(),project.id,project.session_id).run();
    return;
  }
  for (let iteration = 0; iteration < 8; iteration++) {
    const now = new Date(), timestamp = now.toISOString(), token = crypto.randomUUID();
    // A crash consumes an attempt; stop rather than invoke an adapter indefinitely.
    await env.DB.prepare(`UPDATE orchestration_steps SET status='failed',failure_code='RETRIES_EXHAUSTED',updated_at=?,lease_owner=NULL,lease_expires_at=NULL
      WHERE project_id=? AND ((status='running' AND lease_expires_at<=?) OR (status='pending' AND next_attempt_at<=?)) AND attempts>=3
      AND EXISTS (SELECT 1 FROM orchestration_projects p WHERE p.id=project_id AND p.status='running' AND p.session_id IS ? AND ${liveSession})`).bind(timestamp, project.id, timestamp,timestamp,project.session_id).run();
    const step = await env.DB.prepare(`UPDATE orchestration_steps AS s SET status='running',lease_owner=?,lease_expires_at=?,attempts=attempts+1,updated_at=?
      WHERE s.id=(SELECT s.id FROM orchestration_steps s WHERE project_id=? AND attempts<3 AND ((status='pending' AND next_attempt_at<=?) OR (status='running' AND lease_expires_at<=?))
      AND ${readyDependencies}
      AND EXISTS (SELECT 1 FROM orchestration_projects p WHERE p.id=s.project_id AND p.status='running' AND p.session_id IS ? AND ${liveSession})
      AND ${activeCapability}
      AND EXISTS (SELECT 1 FROM workflows w WHERE w.workflow_id=s.workflow_id AND w.status IN ('queued','running'))
      AND NOT EXISTS (SELECT 1 FROM icv_assignments a WHERE a.workflow_id=s.workflow_id AND a.id!=s.assignment_id AND a.status!='failed') ORDER BY s.created_at,s.id LIMIT 1)
      RETURNING id,project_id,workflow_id,assignment_id,icv_id,capability,step_key,name,attempts,lease_owner`)
      .bind(token, new Date(now.getTime() + 120_000).toISOString(), timestamp, project.id, timestamp, timestamp, project.session_id).first<Step>();
    if (!step) {
      // A changed registry or externally modified child workflow must not leave the project silently pending.
      await env.DB.prepare(`UPDATE orchestration_steps AS s SET status='failed',failure_code='STEP_NOT_READY',updated_at=?
        WHERE s.id=(SELECT s.id FROM orchestration_steps s WHERE s.project_id=? AND s.status='pending' AND s.next_attempt_at<=?
          AND ${readyDependencies} AND EXISTS (SELECT 1 FROM orchestration_projects p WHERE p.id=s.project_id AND p.status='running' AND p.session_id IS ? AND ${liveSession})
          AND (NOT EXISTS (SELECT 1 FROM capability_registry c JOIN icv_registry i ON i.id=c.default_icv_id
            WHERE c.capability_name=s.capability AND i.id=s.icv_id AND i.role=s.capability AND i.status='active')
          OR NOT EXISTS (SELECT 1 FROM workflows w WHERE w.workflow_id=s.workflow_id AND w.status IN ('queued','running'))
          OR EXISTS (SELECT 1 FROM icv_assignments a WHERE a.workflow_id=s.workflow_id AND a.id!=s.assignment_id AND a.status!='failed'))
          ORDER BY s.created_at,s.id LIMIT 1)`)
        .bind(timestamp,project.id,timestamp,project.session_id).run();
      return;
    }
    try {
      if (!await authorized(env, project)) {
        await env.DB.prepare("UPDATE orchestration_projects SET status='paused',updated_at=? WHERE id=? AND status='running' AND session_id IS ?")
          .bind(new Date().toISOString(),project.id,project.session_id).run();
        return;
      }
      const result = await executeStep(env, step);
      if (!await authorized(env, project)) {
        await env.DB.prepare("UPDATE orchestration_projects SET status='paused',updated_at=? WHERE id=? AND status='running' AND session_id IS ?")
          .bind(new Date().toISOString(),project.id,project.session_id).run();
        return;
      }
      const committed = new Date().toISOString();
      const inserted = await env.DB.prepare(`INSERT INTO orchestration_results(id,step_id,lease_owner,summary,payload,created_at)
        SELECT ?,s.id,?,?,?,? FROM orchestration_steps s JOIN orchestration_projects p ON p.id=s.project_id
        WHERE s.id=? AND ${activeCapability} AND s.status='running' AND s.lease_owner=? AND s.lease_expires_at>max(?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) AND p.status='running' AND p.session_id IS ? AND ${liveSession}`)
        .bind(crypto.randomUUID(), token, result.summary, JSON.stringify(result.payload), committed, step.id, token, committed, project.session_id).run();
      if (!inserted.meta.changes) {
        await failOwned(env, step, "STEP_NOT_READY", project);
        return;
      }
    } catch (error) {
      const code = error instanceof ResearchSourceError ? error.code : "PERSISTENCE_FAILED";
      const retry = error instanceof ResearchSourceError ? error.retriable : error instanceof Error && /SQLITE_BUSY|SQLITE_LOCKED|database is locked|timeout|temporar/i.test(error.message);
      if (retry && step.attempts < 3) {
        const delay = Math.max(step.attempts === 1 ? 5 : 15, error instanceof ResearchSourceError ? error.retryAfterSeconds ?? 0 : 0);
        const current = new Date(), next = new Date(current.getTime() + delay * 1000);
        await env.DB.prepare(`UPDATE orchestration_steps AS s SET status='pending',failure_code=?,next_attempt_at=?,updated_at=?,lease_owner=NULL,lease_expires_at=NULL
          WHERE id=? AND status='running' AND lease_owner=? AND lease_expires_at>max(?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) AND ${liveProject} AND ${activeCapability}`)
          .bind(code, next.toISOString(), current.toISOString(), step.id, token, current.toISOString(),project.session_id).run();
      } else await failOwned(env, step, code, project);
      return;
    }
  }
}

export async function recoverProjects(env: Env): Promise<void> {
  const now = new Date().toISOString();
  const projects = await env.DB.prepare(`SELECT p.id FROM orchestration_projects p WHERE p.status='running' AND EXISTS (
    SELECT 1 FROM orchestration_steps s WHERE s.project_id=p.id AND
      ((s.status='pending' AND s.next_attempt_at<=?) OR (s.status='running' AND s.lease_expires_at<=?)) AND ${readyDependencies}
    ) ORDER BY p.updated_at,p.id LIMIT 20`).bind(now,now).all<{ id: string }>();
  for (const project of projects.results) await processProject(env, project.id);
}
