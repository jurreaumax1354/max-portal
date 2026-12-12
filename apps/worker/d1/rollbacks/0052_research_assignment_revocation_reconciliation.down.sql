DROP TRIGGER research_reconcile_revoked_retry;
DROP TRIGGER research_reconciliation_event;
DROP TRIGGER icv_assignment_transition_guard;
DROP VIEW research_revoked_retries;
DROP VIEW research_revoked_executions;
CREATE TRIGGER icv_assignment_transition_guard BEFORE UPDATE OF status ON icv_assignments WHEN OLD.status != NEW.status AND NOT ( (OLD.status='assigned' AND NEW.status='accepted') OR (OLD.status='accepted' AND NEW.status='running') OR (OLD.status='running' AND NEW.status IN ('completed','failed')) OR (OLD.status='failed' AND NEW.status='assigned') OR (OLD.status='running' AND NEW.status='assigned' AND EXISTS ( SELECT 1 FROM research_executions e WHERE e.assignment_id=NEW.id AND e.status='running' AND e.lease_owner IS NULL)) ) BEGIN SELECT RAISE(ABORT,'invalid ICV assignment transition'); END;
DELETE FROM d1_migrations WHERE name='0052_research_assignment_revocation_reconciliation.sql';
