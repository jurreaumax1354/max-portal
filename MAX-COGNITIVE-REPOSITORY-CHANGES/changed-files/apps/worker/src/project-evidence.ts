import { sha256 } from './access.js';
import { FREE_TIER_BUDGET } from './bemax/providers/workers-ai-budget.js';
import type { Env } from './types.js';

// Use the gateway's canonical request identity for local receipt recovery too.
export function operationHash(env: Env, body: unknown, template: string | null) {
  const providerId = env.PROJECT_ICV_PROVIDER_ID ?? 'workers-ai';
  const model = env.PROJECT_ICV_MODEL ?? env.BEEMAX_REASONING_MODEL ?? FREE_TIER_BUDGET.defaultModel;
  return sha256(JSON.stringify({ body, providerId, model, ...(template ? { template } : {}) }));
}

// Retain historical observations, but never reuse a withdrawn capability as current authority.
export const registeredDependency = `EXISTS (SELECT 1 FROM capability_registry c
  JOIN icv_registry i ON i.id=c.default_icv_id AND i.role=c.capability_name
  WHERE c.capability_name=dep.capability AND i.id=dep.icv_id AND i.status='active')`;

// dep is the step under examination. No inner join may silently drop a dependency.
export const storedEvidence = `EXISTS (
  SELECT 1 FROM orchestration_results r JOIN orchestration_projects owner ON owner.id=dep.project_id
  JOIN workflows w ON w.workflow_id=dep.workflow_id AND w.created_by=owner.actor AND w.correlation_id=owner.correlation_id
  JOIN icv_assignments a ON a.id=dep.assignment_id AND a.workflow_id=w.workflow_id AND a.assigned_by=owner.actor
  LEFT JOIN project_icv_operations op ON op.step_id=dep.id
  WHERE (r.step_id,a.icv_id,a.status,w.status) IS (dep.id,dep.icv_id,'completed',dep.status)
    AND julianday(r.created_at) BETWEEN julianday(a.assigned_at) AND julianday('now')
    AND length(trim(r.summary))>0 AND json_type(r.payload)='object'
    AND (SELECT count(*)=1 AND (e.actor,e.correlation_id,json_extract(e.details,'$.resultId'),e.created_at)
        IS (owner.actor,owner.correlation_id,r.id,r.created_at)
      FROM orchestration_events e WHERE e.project_id=owner.id AND e.step_id=dep.id AND e.event_type='result_stored')
    AND (op.step_id IS NULL OR (op.status,op.project_id,json_extract(op.response,'$.workflowId'),
      json_extract(op.response,'$.stepId'),json_extract(op.response,'$.assignmentId'),json_extract(op.response,'$.icvId'),
      json_extract(op.response,'$.projectId'),json_extract(op.response,'$.summary'),json_extract(op.response,'$.payload'))
      IS ('completed',owner.id,dep.workflow_id,dep.id,dep.assignment_id,dep.icv_id,owner.id,r.summary,r.payload))
)`;
// v is the owner's step review. Count all receipts so a conflicting duplicate
// cannot be hidden by filtering on its details. Portal orders ties by rowid.
export const reviewJournal = `EXISTS (
  SELECT 1 FROM orchestration_events j
  JOIN orchestration_projects p0 ON p0.id=j.project_id
  JOIN orchestration_results r0 ON r0.step_id=j.step_id
  JOIN orchestration_events e0 ON e0.step_id=j.step_id AND e0.project_id=j.project_id
  WHERE (j.project_id,j.step_id,j.event_type,j.actor,j.correlation_id,j.created_at,json_extract(j.details,'$.resultId'))
    IS (v.project_id,v.step_id,'result_stored',v.actor,p0.correlation_id,r0.created_at,r0.id)
    AND (e0.event_type,e0.actor,e0.correlation_id,e0.created_at,json_extract(e0.details,'$.reviewId'),
      json_extract(e0.details,'$.decision'),json_extract(e0.details,'$.reason'))
      IS ('review_recorded',v.actor,p0.correlation_id,v.reviewed_at,v.id,v.decision,v.reason)
    AND j.rowid<e0.rowid
    AND (SELECT count(*) FROM orchestration_events x WHERE x.step_id=v.step_id AND x.project_id=v.project_id
      AND x.event_type IN ('result_stored','review_recorded'))=2
)`;
export const approvedEvidence = `(dep.status='completed' AND ${registeredDependency} AND ${storedEvidence} AND EXISTS (
  SELECT 1 FROM orchestration_reviews v JOIN orchestration_projects owner ON owner.id=v.project_id
  WHERE v.project_id=dep.project_id AND v.step_id=dep.id AND v.actor=owner.actor AND v.decision='approved'
    AND ${reviewJournal} AND length(trim(v.reason))>0
    AND julianday(v.reviewed_at) BETWEEN (SELECT julianday(created_at) FROM orchestration_results WHERE step_id=dep.id) AND julianday('now')))`;
// Recheck the entire project-local lineage at each authority boundary. UNION
// deduplicates shared ancestors and terminates even for a malformed cycle.
const ancestry = `WITH RECURSIVE parents(id) AS (
  SELECT depends_on FROM orchestration_dependencies WHERE step_id=s.id AND project_id=s.project_id
  UNION
  SELECT d.depends_on FROM orchestration_dependencies d JOIN parents ON parents.id=d.step_id
    WHERE d.project_id=s.project_id
) SELECT 1 FROM parents LEFT JOIN orchestration_steps dep ON dep.id=parents.id AND dep.project_id=s.project_id`;
export const readyDependencies = `NOT EXISTS (${ancestry} WHERE dep.id IS NULL OR dep.id=s.id OR NOT ${approvedEvidence})`;
export const brokenDependency = `EXISTS (${ancestry} WHERE dep.id IS NULL OR dep.id=s.id
  OR (dep.status='completed' AND NOT ${approvedEvidence}))`;

// Attempts reset on manual retry. Count original claims, including pre-upgrade ones.
export const claimCount = `(SELECT count(*) FROM orchestration_events e WHERE e.project_id=s.project_id
  AND e.step_id=s.id AND e.event_type IN ('step_started','step_reclaimed'))`;
export const completedReceipt = `EXISTS (SELECT 1 FROM project_icv_operations op WHERE op.step_id=s.id
  AND op.project_id=s.project_id AND op.status='completed' AND op.response IS NOT NULL)`;
