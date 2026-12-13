import { sha256 } from './access.js';
import { FREE_TIER_BUDGET } from './bemax/providers/workers-ai-budget.js';
import type { Env } from './types.js';

// Use the gateway's canonical request identity for local receipt recovery too.
export function operationHash(env: Env, body: unknown, template: string | null) {
  const providerId = env.PROJECT_ICV_PROVIDER_ID ?? 'workers-ai';
  const model = env.PROJECT_ICV_MODEL ?? env.BEEMAX_REASONING_MODEL ?? FREE_TIER_BUDGET.defaultModel;
  return sha256(JSON.stringify({ body, providerId, model, ...(template ? { template } : {}) }));
}

// dep is the step under examination. No inner join may silently drop a dependency.
export const storedEvidence = `EXISTS (
  SELECT 1 FROM orchestration_results r JOIN orchestration_projects owner ON owner.id=dep.project_id
  JOIN workflows w ON w.workflow_id=dep.workflow_id AND w.created_by=owner.actor AND w.correlation_id=owner.correlation_id
  JOIN icv_assignments a ON a.id=dep.assignment_id AND a.workflow_id=w.workflow_id AND a.assigned_by=owner.actor
  LEFT JOIN project_icv_operations op ON op.step_id=dep.id
  WHERE r.step_id=dep.id AND a.icv_id=dep.icv_id AND a.status='completed' AND w.status=dep.status
    AND length(trim(r.summary))>0 AND json_type(r.payload)='object'
    AND (SELECT count(*)=1 AND min(json_extract(e.details,'$.resultId'))=r.id
      FROM orchestration_events e WHERE e.project_id=owner.id AND e.step_id=dep.id AND e.actor=owner.actor
        AND e.correlation_id=owner.correlation_id AND e.event_type='result_stored')
    AND (op.step_id IS NULL OR (op.status,op.project_id,json_extract(op.response,'$.workflowId'),
      json_extract(op.response,'$.stepId'),json_extract(op.response,'$.assignmentId'),json_extract(op.response,'$.icvId'),
      json_extract(op.response,'$.projectId'),json_extract(op.response,'$.summary'),json_extract(op.response,'$.payload'))
      IS ('completed',owner.id,dep.workflow_id,dep.id,dep.assignment_id,dep.icv_id,owner.id,r.summary,r.payload))
)`;
export const approvedEvidence = `(dep.status='completed' AND ${storedEvidence} AND EXISTS (
  SELECT 1 FROM orchestration_reviews v JOIN orchestration_projects owner ON owner.id=v.project_id
  WHERE v.project_id=dep.project_id AND v.step_id=dep.id AND v.actor=owner.actor AND v.decision='approved'
    AND length(trim(v.reason))>0))`;
export const readyDependencies = `NOT EXISTS (SELECT 1 FROM orchestration_dependencies d
  LEFT JOIN orchestration_steps dep ON dep.id=d.depends_on AND dep.project_id=s.project_id
  WHERE d.step_id=s.id AND (dep.id IS NULL OR NOT ${approvedEvidence}))`;

// Attempts reset on manual retry. Count original claims, including pre-upgrade ones.
export const claimCount = `(SELECT count(*) FROM orchestration_events e WHERE e.project_id=s.project_id
  AND e.step_id=s.id AND e.event_type IN ('step_started','step_reclaimed'))`;
export const completedReceipt = `EXISTS (SELECT 1 FROM project_icv_operations op WHERE op.step_id=s.id
  AND op.project_id=s.project_id AND op.status='completed' AND op.response IS NOT NULL)`;
