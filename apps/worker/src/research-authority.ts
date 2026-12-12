// The execution UUID is also the primary key of its authority event. Insert both
// in the same batch: a retry must never infer its issuer from the current caller.
export function authorityEvent(db: D1Database, executionId: string, sessionId: string | null, leaseDigest: string) {
  return db.prepare(`INSERT INTO research_runtime_events
    (id,workflow_id,assignment_id,icv_id,correlation_id,actor,event_type,created_at,details)
    SELECT e.id,e.workflow_id,e.assignment_id,a.icv_id,w.correlation_id,e.actor,'execution_authorized',e.started_at,
      json_object('sessionId',?,'capability','research','leaseDigest',?,'leaseExpiresAt',e.lease_expires_at)
    FROM research_executions e JOIN workflows w ON w.workflow_id=e.workflow_id
    JOIN icv_assignments a ON a.id=e.assignment_id WHERE e.id=? AND ? IS NOT NULL`).bind(sessionId, leaseDigest, executionId, sessionId);
}

// SQL evaluated inside the state-changing statement, not just at request entry.
// Legacy synthetic/opaque executions are accepted only outside production.
export function sessionFence(requireSession: boolean) {
  const marker = "m.id=research_executions.id AND m.event_type='execution_authorized'";
  const live = `EXISTS (SELECT 1 FROM research_runtime_events m JOIN staff_sessions s
    ON s.id=json_extract(m.details,'$.sessionId') WHERE ${marker} AND s.user_id=research_executions.actor
    AND s.role='Governor' AND s.revoked_at IS NULL AND s.expires_at>(julianday('now')-2440587.5)*86400000)`;
  return requireSession ? live : `(${live} OR NOT EXISTS (SELECT 1 FROM research_runtime_events m
    WHERE ${marker} AND json_extract(m.details,'$.sessionId') IS NOT NULL))`;
}

export const researchReady = `EXISTS (SELECT 1 FROM icv_assignments a
  JOIN icv_registry i ON i.id=a.icv_id JOIN capability_registry c ON c.default_icv_id=i.id
  JOIN workflows w ON w.workflow_id=a.workflow_id
  WHERE a.id=research_executions.assignment_id AND a.workflow_id=research_executions.workflow_id
    AND i.id='research-icv' AND i.role='research' AND i.status='active' AND c.capability_name='research'
    AND w.status='running')`;
