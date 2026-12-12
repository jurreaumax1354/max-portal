-- MAX-002B. WP003 records AUTH_004 for several causes. Bind the original
-- execution grant to the session AND the action that first revoked it (0028).
CREATE VIEW research_revoked_executions AS
SELECT e.id, e.assignment_id, e.workflow_id, e.actor, e.started_at, e.finished_at, e.retry_count,
       g.correlation_id, s.revoked_at,
       (e.lease_owner IS NULL AND e.lease_acquired_at IS NULL AND e.lease_expires_at IS NULL
        AND e.next_retry_at IS NULL AND e.retry_count > 0) AS released
FROM research_executions e
JOIN icv_assignments a ON a.id=e.assignment_id AND a.workflow_id=e.workflow_id AND a.icv_id='research-icv'
JOIN research_runtime_events g ON g.id=e.id AND g.event_type='execution_authorized'
  AND g.assignment_id=a.id AND g.icv_id=a.icv_id AND g.workflow_id=e.workflow_id
  AND g.actor=e.actor AND g.created_at=e.started_at AND json_extract(g.details,'$.capability')='research'
JOIN staff_sessions s ON s.id=json_extract(g.details,'$.sessionId') AND s.user_id=e.actor AND s.role='Governor'
WHERE e.status='failed' AND e.last_error='AUTH_004' AND e.failure_reason='AUTH_004: execution authority unavailable'
  AND s.created_at<=round(unixepoch(e.started_at,'subsec')*1000)
  AND s.revoked_at BETWEEN round(unixepoch(e.started_at,'subsec')*1000) AND round(unixepoch(e.finished_at,'subsec')*1000)
  AND ((s.revoked_reason='user_revoked' AND EXISTS (
    SELECT 1 FROM staff_revocations r WHERE r.user_id=s.user_id AND r.created_at=s.revoked_at
      AND (r.target_session_id=s.id OR r.all_sessions=1)))
    OR (s.revoked_reason='refresh_reuse' AND EXISTS (
    SELECT 1 FROM staff_refresh_replays r WHERE r.user_id=s.user_id AND r.created_at=s.revoked_at)));

-- 0026 and 0032 journal the same retry count on release. The assignment
-- uniquely identifies its execution. Never infer release from a null owner alone.
CREATE VIEW research_revoked_retries AS
SELECT e.* FROM research_revoked_executions e
JOIN workflows w ON w.workflow_id=e.workflow_id AND w.status='failed' AND w.correlation_id=e.correlation_id
WHERE e.released AND json_extract(w.payload,'$.type')='research'
  AND NOT EXISTS (SELECT 1 FROM workflow_results WHERE workflow_id=e.workflow_id)
  AND (SELECT count(DISTINCT j.event_type) FROM research_runtime_events j
       WHERE j.assignment_id=e.assignment_id AND j.workflow_id=e.workflow_id AND j.actor=e.actor
         AND j.icv_id='research-icv' AND j.correlation_id=e.correlation_id
         AND j.event_type IN ('assignment_requeued','retry_scheduled')
         AND json_extract(j.details,'$.retryCount')=e.retry_count
         AND j.created_at>=e.started_at AND round(unixepoch(j.created_at,'subsec')*1000)<=e.revoked_at)=2;

DROP TRIGGER icv_assignment_transition_guard;
CREATE TRIGGER icv_assignment_transition_guard BEFORE UPDATE OF status ON icv_assignments
WHEN OLD.status != NEW.status AND NOT (
  (OLD.status='assigned' AND NEW.status='accepted') OR
  (OLD.status='accepted' AND NEW.status='running') OR
  (OLD.status='running' AND NEW.status IN ('completed','failed')) OR
  (OLD.status='failed' AND NEW.status='assigned' AND NOT EXISTS (
    SELECT 1 FROM research_revoked_executions WHERE assignment_id=OLD.id)
    AND NOT EXISTS (SELECT 1 FROM research_runtime_events WHERE assignment_id=OLD.id AND event_type='assignment_reconciled')) OR
  (OLD.status='assigned' AND NEW.status='failed' AND EXISTS (
    SELECT 1 FROM research_revoked_retries WHERE assignment_id=OLD.id AND finished_at=NEW.completed_at)) OR
  (OLD.status='running' AND NEW.status='assigned' AND EXISTS (
    SELECT 1 FROM research_executions e WHERE e.assignment_id=NEW.id AND e.status='running' AND e.lease_owner IS NULL))
) BEGIN SELECT RAISE(ABORT,'invalid ICV assignment transition'); END;

-- 0026 writes this event after failing the workflow, inside the execution
-- update. The status predicate serializes duplicate deliveries and the backfill.
CREATE TRIGGER research_reconcile_revoked_retry AFTER INSERT ON research_runtime_events
WHEN NEW.event_type='execution_failed' BEGIN
  UPDATE icv_assignments SET status='failed',completed_at=NEW.created_at
  WHERE id=NEW.assignment_id AND status='assigned' AND EXISTS (
    SELECT 1 FROM research_revoked_retries e WHERE e.assignment_id=NEW.assignment_id
      AND e.workflow_id=NEW.workflow_id AND e.actor=NEW.actor AND e.finished_at=NEW.created_at);
END;

-- Only the new edge emits this event. 0026 releases the slot in the same statement.
CREATE TRIGGER research_reconciliation_event AFTER UPDATE OF status ON icv_assignments
WHEN OLD.status='assigned' AND NEW.status='failed' BEGIN
  INSERT INTO research_runtime_events(id,workflow_id,assignment_id,icv_id,correlation_id,actor,event_type,created_at,details)
    SELECT 'assignment_reconciled:'||e.id,e.workflow_id,NEW.id,NEW.icv_id,e.correlation_id,e.actor,
      'assignment_reconciled',strftime('%Y-%m-%dT%H:%M:%fZ','now'),
      json_object('executionId',e.id,'from','assigned','to','failed','reason','issuing_session_revoked',
                  'revokedAt',e.revoked_at,'retryCount',e.retry_count)
    FROM research_revoked_executions e WHERE e.assignment_id=NEW.id
      AND NOT EXISTS (SELECT 1 FROM research_runtime_events j WHERE j.id='assignment_reconciled:'||e.id
        AND j.event_type='assignment_reconciled' AND j.assignment_id=NEW.id AND j.workflow_id=NEW.workflow_id
        AND j.actor=e.actor AND json_extract(j.details,'$.executionId')=e.id);
END;

UPDATE icv_assignments AS a SET status='failed',completed_at=e.finished_at
FROM research_revoked_retries e WHERE a.id=e.assignment_id AND a.status='assigned';
