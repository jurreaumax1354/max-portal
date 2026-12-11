-- Only newly created projects opt in; existing project graphs remain intact.
CREATE TABLE max_layer_sequential_projects (
  project_id TEXT PRIMARY KEY REFERENCES orchestration_projects(id)
);

DROP TRIGGER orchestration_reviewed;
CREATE TRIGGER orchestration_reviewed AFTER INSERT ON orchestration_reviews BEGIN
  UPDATE workflows SET status='completed',updated_at=NEW.reviewed_at,updated_by=NEW.actor,transition_reason=NEW.reason,revision=revision+1,
    payload=json_set(payload,'$.status','completed','$.completedAt',NEW.reviewed_at)
    WHERE NEW.decision='approved' AND NEW.step_id IS NOT NULL AND workflow_id=(SELECT workflow_id FROM orchestration_steps WHERE id=NEW.step_id) AND status='review';
  UPDATE orchestration_steps SET status='completed',updated_at=NEW.reviewed_at WHERE id=NEW.step_id AND NEW.decision='approved';
  UPDATE orchestration_steps SET status='failed',failure_code='REVIEW_REJECTED',updated_at=NEW.reviewed_at WHERE id=NEW.step_id AND NEW.decision='rejected';
  UPDATE orchestration_projects SET status='review',updated_at=NEW.reviewed_at
    WHERE id=NEW.project_id AND NEW.step_id IS NOT NULL AND status='running'
    AND NOT EXISTS (SELECT 1 FROM orchestration_steps WHERE project_id=NEW.project_id AND status!='completed')
    AND (NOT EXISTS (SELECT 1 FROM max_layer_sequential_projects WHERE project_id=NEW.project_id)
      OR EXISTS (SELECT 1 FROM orchestration_steps WHERE id=NEW.step_id AND step_key='review' AND status='completed'));
  UPDATE orchestration_projects SET status='completed',updated_at=NEW.reviewed_at WHERE id=NEW.project_id AND NEW.step_id IS NULL AND NEW.decision='approved' AND status='review';
  UPDATE orchestration_projects SET status='failed',updated_at=NEW.reviewed_at WHERE id=NEW.project_id AND NEW.step_id IS NULL AND NEW.decision='rejected' AND status='review';
  INSERT INTO orchestration_events SELECT lower(hex(randomblob(16))),NEW.project_id,NEW.step_id,'review_recorded',NEW.actor,correlation_id,
    json_object('reviewId',NEW.id,'reason',NEW.reason,'decision',NEW.decision),NEW.reviewed_at FROM orchestration_projects WHERE id=NEW.project_id;
END;
