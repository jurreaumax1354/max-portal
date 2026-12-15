import { sha256, staffIdentity } from "../access.js";
import { reviewJournal } from "../project-evidence.js";
import { liveWriter } from "../session-write.js";
import type { Env } from "../types.js";
import { publicWebUrl } from "../bemax/web/search.js";
import {
  resolveCapability,
  CapabilityResolutionError,
  type CapabilityRegistration,
} from "./capability-resolver.js";
import { parseDiscovery } from "../max-layer-discovery.js";
import { evaluate } from "./evaluation.js";

// One row per assignment. Journal entries are existence checks: retries, duplicate
// notifications and review events must never multiply the sample denominator.
const history = `SELECT a.id assignmentId,a.assigned_at assignedAt,a.status assignmentStatus,a.completed_at finishedAt,
  w.workflow_id workflowId,w.correlation_id correlationId,w.name,w.module_name module,
  s.project_id projectId,s.id stepId,s.step_key stepKey,s.status stepStatus,c.id conversationId,m.template,
  coalesce(s.capability,res.capability) capability,e.id executionId,e.execution_mode executionMode,
  e.status executionStatus,e.started_at startedAt,
  CASE WHEN a.status='running' AND (s.id IS NOT NULL OR e.id IS NOT NULL) THEN
    coalesce(s.lease_expires_at,e.lease_expires_at,'') <= strftime('%Y-%m-%dT%H:%M:%fZ','now') END expired,
  coalesce(pr.id,r.result_id) resultId,coalesce(pr.created_at,r.created_at) resultAt,
  CASE WHEN s.capability='research' OR (e.execution_mode='research' AND r.lease_owner IS NOT NULL)
    OR (m.template IS NOT NULL AND s.step_key='discovery') OR op.status='completed' THEN coalesce(pr.payload,r.payload) END payload,op.model requestedModel,op.status operationStatus,
  CASE WHEN s.id IS NOT NULL THEN 'project' WHEN r.origin='demonstration' THEN 'demonstration'
    WHEN r.result_id IS NOT NULL AND r.lease_owner IS NULL THEN 'manual' ELSE e.execution_mode END origin,
  coalesce(v.decision,CASE WHEN rr.workflow_id IS NOT NULL THEN 'approved' END) review,
  coalesce(v.reviewed_at,rr.reviewed_at) reviewedAt,coalesce(v.actor,rr.actor) reviewer,
  coalesce(s.failure_code,e.last_error) failureCode,
  EXISTS(SELECT 1 FROM research_revoked_executions x WHERE x.id=e.id) revoked,
  (EXISTS(SELECT 1 FROM orchestration_events j
    WHERE j.project_id=s.project_id AND j.step_id=s.id AND j.event_type IN ('step_reclaimed','step_retry_scheduled','step_retry_requested'))
    OR EXISTS(SELECT 1 FROM research_runtime_events j WHERE j.workflow_id=w.workflow_id AND j.assignment_id=a.id
      AND j.icv_id=a.icv_id AND j.event_type IN ('assignment_requeued','lease_expired','retry_scheduled'))) interrupted
FROM icv_assignments a JOIN workflows w ON w.workflow_id=a.workflow_id AND w.created_by=a.assigned_by
LEFT JOIN orchestration_steps s ON s.workflow_id=w.workflow_id
LEFT JOIN orchestration_projects p ON p.id=s.project_id AND p.actor=w.created_by
LEFT JOIN orchestration_max_layer m ON m.project_id=p.id
LEFT JOIN bemax_conversation_projects link ON link.project_id=p.id
LEFT JOIN bemax_conversations c ON c.id=link.conversation_id AND c.owner_id=p.actor
LEFT JOIN orchestration_results pr ON pr.step_id=s.id
LEFT JOIN project_icv_operations op ON op.step_id=s.id AND op.project_id=p.id
LEFT JOIN orchestration_reviews v ON v.step_id=s.id AND v.project_id=p.id AND v.actor=p.actor
  AND julianday(pr.created_at)>=julianday(a.assigned_at) AND ${reviewJournal}
  AND length(trim(v.reason))>0 AND julianday(v.reviewed_at) BETWEEN julianday(pr.created_at) AND julianday('now')
LEFT JOIN research_resolutions res ON res.workflow_id=w.workflow_id AND res.icv_id=a.icv_id AND s.id IS NULL
LEFT JOIN research_executions e ON e.assignment_id=a.id AND e.workflow_id=w.workflow_id AND s.id IS NULL
LEFT JOIN workflow_results r ON r.execution_id=e.id AND r.assignment_id=a.id AND r.workflow_id=w.workflow_id AND r.icv_id=a.icv_id
LEFT JOIN research_reviews rr ON rr.workflow_id=r.workflow_id AND rr.actor=w.updated_by
  AND w.status='completed' AND length(trim(rr.reason))>0
  AND julianday(rr.reviewed_at) BETWEEN julianday(r.created_at) AND julianday('now')
  AND (SELECT count(*)=1 AND (j.actor,j.assignment_id,j.icv_id,j.correlation_id,j.created_at,json_extract(j.details,'$.review'))
    IS (rr.actor,a.id,a.icv_id,w.correlation_id,rr.reviewed_at,rr.reason)
    FROM research_runtime_events j WHERE j.workflow_id=w.workflow_id AND j.event_type='workflow_completed')
WHERE a.icv_id=? AND a.assigned_by=? AND (s.id IS NULL OR (p.id IS NOT NULL AND s.icv_id=a.icv_id AND s.assignment_id=a.id))
  AND a.assigned_at>=? AND a.assigned_at<? AND ${liveWriter}
ORDER BY a.assigned_at DESC,a.id DESC LIMIT 51`;

type Row = {
  assignmentId: string;
  assignedAt: string;
  assignmentStatus: string;
  finishedAt: string | null;
  workflowId: string;
  correlationId: string;
  name: string;
  module: string;
  projectId: string | null;
  stepId: string | null;
  stepKey: string | null;
  stepStatus: string | null;
  template: string | null;
  conversationId: string | null;
  capability: string | null;
  executionId: string | null;
  executionStatus: string | null;
  startedAt: string | null;
  expired: number | null;
  executionMode: string | null;
  resultId: string | null;
  resultAt: string | null;
  payload: string | null;
  requestedModel: string | null;
  operationStatus: string | null;
  origin: string | null;
  review: "approved" | "rejected" | null;
  reviewedAt: string | null;
  reviewer: string | null;
  failureCode: string | null;
  revoked: number;
  interrupted: number;
};

export function researchAttribution(payload: string | null) {
  const data = JSON.parse(payload ?? "null");
  if (data?.completedBy !== "research-icv") return null;
  const citations: unknown[] = Array.isArray(data?.citations)
    ? data.citations
    : [];
  const findings: unknown[] = Array.isArray(data?.findings)
    ? data.findings
    : [];
  const sources = new Map<string, string>();
  for (const item of citations) {
    const c = item as Record<string, unknown> | null;
    if (
      typeof c?.id !== "string" ||
      !c.id.trim() ||
      sources.has(c.id) ||
      !publicWebUrl(c.url) ||
      typeof c.source !== "string" ||
      !c.source.trim() ||
      typeof c.contentSha256 !== "string" ||
      !/^[a-f0-9]{64}$/.test(c.contentSha256) ||
      typeof c.publishedAt !== "string" ||
      typeof c.accessedAt !== "string" ||
      !(Date.parse(c.publishedAt) <= Date.parse(c.accessedAt))
    )
      return null;
    sources.set(c.id, c.contentSha256);
  }
  if (
    !findings.length ||
    !findings.every((item) => {
      const f = item as Record<string, unknown> | null;
      return (
        typeof f?.text === "string" &&
        !!f.text.trim() &&
        typeof f.citation === "string" &&
        sources.has(f.citation)
      );
    })
  )
    return null;
  return {
    sources: Array.from(sources, ([id, sha256]) => ({ id, sha256 })),
    findings: findings.length,
    reportedConfidence: data.freshness?.confidence === "low" ? "low" : null,
  };
}

async function observation(row: Row) {
  const { payload, name, interrupted, revoked, expired, ...trace } = row;
  const task = await sha256(
    JSON.stringify([
      row.module,
      row.capability,
      row.template,
      row.stepKey,
      name,
      row.origin,
    ]),
  );
  const research =
    row.capability === "research" &&
    (row.origin === "research" || row.origin === "project");
  const attribution = research && row.resultId ? researchAttribution(payload) : null;
  let complete: boolean | null = null;
  if (row.resultId) {
    if (research) complete = !!attribution;
    else if (row.template && row.stepKey === "discovery")
      complete = !!parseDiscovery(JSON.parse(payload ?? "null")?.discovery);
    else if (row.operationStatus === "completed") {
      const text = JSON.parse(payload ?? "null")?.text;
      complete = typeof text === "string" && !!text.trim();
    }
  }
  return {
    ...trace,
    complete,
    phase:
      expired || row.stepStatus === "pending"
        ? "interrupted"
        : row.assignmentStatus === "running"
          ? "executing"
          : row.assignmentStatus,
    task,
    interrupted:
      !!interrupted || !!revoked || !!expired || row.stepStatus === "pending",
    revoked: !!revoked,
    evidence: attribution,
    evidenceExpected: research && !!row.resultId,
  };
}
export type Observation = Awaited<ReturnType<typeof observation>>;

/** Internal ICVS read. Dates select assignment cohorts, not historical snapshots of mutable state. */
export async function individualReport(
  request: Request,
  env: Env,
  icvId: string,
  from: Date,
  split: Date,
  until: Date,
) {
  const actor = await staffIdentity(request, env);
  if (actor?.role !== "Governor") throw new Error("Governor required");
  if (!(from < split && split < until))
    throw new RangeError("Invalid assignment windows");
  const session = actor.sessionId ?? null;
  const [registration, rows] = await env.DB.batch([
    env.DB.prepare(
      `SELECT i.id,i.status,i.role,c.default_icv_id target FROM icv_registry i
      LEFT JOIN capability_registry c ON c.capability_name=i.role WHERE i.id=? AND ${liveWriter}`,
    ).bind(icvId, session, session, actor.id),
    env.DB.prepare(history).bind(
      icvId,
      actor.id,
      from.toISOString(),
      until.toISOString(),
      session,
      session,
      actor.id,
    ),
  ]);
  const binding = registration.results[0] as
    (CapabilityRegistration & { target: string | null }) | undefined;
  if (!binding) return null;
  let available = false;
  try {
    await resolveCapability(
      { get: async () => binding, getTarget: async () => binding.target },
      binding.role,
    );
    available = true;
  } catch (error) {
    if (!(error instanceof CapabilityResolutionError)) throw error;
  }
  const observations = await Promise.all(
    (rows.results as Row[]).slice(0, 50).map(observation),
  );
  const truncated = rows.results.length > 50;
  // Identical task labels can span multiple projects of one Governor. Preserve
  // the owner-wide trend, but never use it to describe an individual project.
  const projects = new Map<string, Observation[]>();
  if (!truncated) {
    for (const row of observations) {
      if (!row.projectId) continue;
      const group = projects.get(row.projectId) ?? [];
      group.push(row);
      projects.set(row.projectId, group);
    }
  }
  return {
    icvId,
    registration: binding.status,
    available,
    observations,
    truncated,
    windows: [from.toISOString(), split.toISOString(), until.toISOString()],
    baselines: truncated ? null : evaluate(observations, split.toISOString()),
    projectBaselines: truncated ? null : Array.from(projects, ([projectId, group]) => ({
      projectId, baselines: evaluate(group, split.toISOString()),
    })),
  };
}
