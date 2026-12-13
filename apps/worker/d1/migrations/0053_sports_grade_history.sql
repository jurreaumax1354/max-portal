-- Private history. Legacy accuracy rows remain the originals; reconciliation is explicit.
PRAGMA foreign_keys = ON;
CREATE TABLE sports_result_revisions (
  id TEXT PRIMARY KEY NOT NULL,
  game_id TEXT NOT NULL REFERENCES sports_games(id),
  grade_count INTEGER NOT NULL CHECK(grade_count>0),
  revision INTEGER NOT NULL CHECK(revision >= 1),
  previous_id TEXT UNIQUE,
  home_score INTEGER NOT NULL CHECK(typeof(home_score)='integer' AND home_score>=0),
  away_score INTEGER NOT NULL CHECK(typeof(away_score)='integer' AND away_score>=0),
  origin TEXT NOT NULL CHECK(origin IN ('legacy-backfill','correction')),
  source TEXT NOT NULL CHECK(length(trim(source))>0),
  created_at TEXT NOT NULL,
  reason TEXT,
  actor_id TEXT,
  proposal_id TEXT UNIQUE REFERENCES bemax_command_proposals(id),
  confirmation_id TEXT UNIQUE REFERENCES bemax_command_events(id),
  input_hash TEXT,
  UNIQUE(game_id,revision), UNIQUE(game_id,id),
  FOREIGN KEY(game_id,previous_id) REFERENCES sports_result_revisions(game_id,id),
  CHECK((revision=1 AND origin='legacy-backfill' AND previous_id IS NULL AND proposal_id IS NULL
         AND actor_id IS NULL AND reason IS NULL AND confirmation_id IS NULL AND input_hash IS NULL)
     OR (revision>1 AND origin='correction' AND previous_id IS NOT NULL AND proposal_id IS NOT NULL
         AND actor_id IS NOT NULL AND length(trim(actor_id))>0 AND reason IS NOT NULL AND length(trim(reason))>0
         AND confirmation_id IS NOT NULL AND input_hash IS NOT NULL))
);
CREATE TABLE sports_grade_revisions (
  result_id TEXT NOT NULL REFERENCES sports_result_revisions(id),
  prediction_version_id TEXT NOT NULL REFERENCES sports_prediction_versions(id),
  original_accuracy_id TEXT NOT NULL REFERENCES sports_accuracy(id),
  previous_result_id TEXT,
  graded_at TEXT NOT NULL,
  win_correct INTEGER NOT NULL CHECK(win_correct IN (0,1)),
  spread_error REAL NOT NULL CHECK(spread_error>=0),
  spread_accurate INTEGER NOT NULL CHECK(spread_accurate IN (0,1)),
  total_error REAL NOT NULL CHECK(total_error>=0),
  total_accurate INTEGER NOT NULL CHECK(total_accurate IN (0,1)),
  brier_score REAL NOT NULL CHECK(brier_score>=0),
  PRIMARY KEY(result_id,prediction_version_id),
  FOREIGN KEY(previous_result_id,prediction_version_id) REFERENCES sports_grade_revisions(result_id,prediction_version_id)
);
CREATE INDEX sports_grade_history_version ON sports_grade_revisions(prediction_version_id,result_id);
CREATE INDEX sports_grade_history_original ON sports_grade_revisions(original_accuracy_id);
-- Fence changes between reconciliation/preview and the transaction. Only a fully graded game can enter history.
CREATE TRIGGER sports_result_set_guard BEFORE INSERT ON sports_result_revisions
WHEN NEW.grade_count != (SELECT COUNT(*) FROM sports_accuracy WHERE game_id=NEW.game_id)
 OR NEW.grade_count != (SELECT COUNT(*) FROM sports_prediction_versions v JOIN sports_games g ON g.id=v.game_id
    WHERE v.game_id=NEW.game_id AND julianday(v.created_at)<julianday(g.game_date))
 OR EXISTS (SELECT 1 FROM sports_result_revisions WHERE id=NEW.id OR (game_id=NEW.game_id AND revision=NEW.revision))
 OR (NEW.origin='legacy-backfill' AND (
   NOT EXISTS (SELECT 1 FROM sports_games WHERE id=NEW.game_id AND status='final' AND home_score=NEW.home_score AND away_score=NEW.away_score)
   OR EXISTS (SELECT 1 FROM sports_accuracy WHERE game_id=NEW.game_id AND (actual_home_score!=NEW.home_score OR actual_away_score!=NEW.away_score))))
BEGIN SELECT RAISE(ABORT,'Conflicting result or grade set'); END;
CREATE TRIGGER sports_revision_confirmation BEFORE INSERT ON sports_result_revisions
WHEN NEW.origin='correction' AND NOT EXISTS (
  SELECT 1 FROM sports_result_revisions r JOIN bemax_command_proposals p ON p.id=NEW.proposal_id
    JOIN bemax_command_events e ON e.id=NEW.confirmation_id AND e.proposal_id=p.id
  WHERE r.id=NEW.previous_id AND r.game_id=NEW.game_id AND r.revision+1=NEW.revision
    AND p.status='executing' AND p.updated_at=NEW.created_at AND p.expires_at>NEW.created_at AND p.tool_id='sports.correct' AND p.actor_id=NEW.actor_id AND p.input_hash=NEW.input_hash
    AND e.event_type='confirmed' AND e.actor_id=p.actor_id AND e.tool_id=p.tool_id
    AND json_extract(p.input_json,'$.gameId')=NEW.game_id AND json_extract(p.input_json,'$.previousId')=NEW.previous_id
    AND json_extract(p.input_json,'$.resultId')=NEW.id AND json_extract(p.input_json,'$.reason')=NEW.reason
    AND json_extract(p.input_json,'$.source')=NEW.source AND CAST(json_extract(p.input_json,'$.home') AS INTEGER)=NEW.home_score
    AND CAST(json_extract(p.input_json,'$.away') AS INTEGER)=NEW.away_score)
BEGIN SELECT RAISE(ABORT,'Invalid result confirmation'); END;
CREATE TRIGGER sports_grade_lineage BEFORE INSERT ON sports_grade_revisions
WHEN EXISTS (SELECT 1 FROM sports_grade_revisions WHERE result_id=NEW.result_id AND prediction_version_id=NEW.prediction_version_id)
 OR NOT EXISTS (SELECT 1 FROM sports_accuracy a JOIN sports_result_revisions r ON r.game_id=a.game_id
  JOIN sports_prediction_versions v ON v.id=a.prediction_version_id AND v.game_id=r.game_id AND v.prediction_id=a.prediction_id
  WHERE a.id=NEW.original_accuracy_id AND v.id=NEW.prediction_version_id AND r.id=NEW.result_id
    AND r.previous_id IS NEW.previous_result_id)
BEGIN SELECT RAISE(ABORT,'Invalid grade lineage'); END;
-- CLV enrichment remains permitted. The original grade and its identity cannot be amended in place.
CREATE TRIGGER sports_original_grade_guard BEFORE UPDATE OF id,prediction_id,prediction_version_id,game_id,home_team_id,away_team_id,
 model_version,predicted_home_win_prob,predicted_spread,predicted_total,confidence,actual_home_score,actual_away_score,
 win_correct,spread_error,spread_accurate,total_error,total_accurate,brier_score,settled_at ON sports_accuracy
 WHEN EXISTS (SELECT 1 FROM sports_grade_revisions WHERE original_accuracy_id=OLD.id)
 BEGIN SELECT RAISE(ABORT,'Immutable original grade'); END;
CREATE TRIGGER sports_revision_log AFTER INSERT ON sports_result_revisions BEGIN
 INSERT INTO sports_governance_log(event_type,entity_id,created_at) VALUES('result.' || NEW.origin,NEW.id,NEW.created_at);
END;
CREATE TRIGGER sports_results_no_update BEFORE UPDATE ON sports_result_revisions BEGIN SELECT RAISE(ABORT,'Immutable result'); END;
CREATE TRIGGER sports_results_no_delete BEFORE DELETE ON sports_result_revisions BEGIN SELECT RAISE(ABORT,'Immutable result'); END;
CREATE TRIGGER sports_grades_no_update BEFORE UPDATE ON sports_grade_revisions BEGIN SELECT RAISE(ABORT,'Immutable grade'); END;
CREATE TRIGGER sports_grades_no_delete BEFORE DELETE ON sports_grade_revisions BEGIN SELECT RAISE(ABORT,'Immutable grade'); END;

CREATE VIEW sports_current_results AS SELECT r.* FROM sports_result_revisions r
 WHERE NOT EXISTS (SELECT 1 FROM sports_result_revisions next WHERE next.previous_id=r.id);
-- One output per existing accuracy row, including unconverted or quarantined games.
CREATE VIEW sports_accuracy_current AS
SELECT a.id,a.prediction_id,a.prediction_version_id,a.game_id,a.home_team_id,a.away_team_id,a.model_version,
 a.predicted_home_win_prob,a.predicted_spread,a.predicted_total,a.confidence,
 CASE WHEN g.result_id IS NULL THEN a.actual_home_score ELSE r.home_score END AS actual_home_score,
 CASE WHEN g.result_id IS NULL THEN a.actual_away_score ELSE r.away_score END AS actual_away_score,
 COALESCE(g.win_correct,a.win_correct) AS win_correct,COALESCE(g.spread_error,a.spread_error) AS spread_error,
 COALESCE(g.spread_accurate,a.spread_accurate) AS spread_accurate,COALESCE(g.total_error,a.total_error) AS total_error,
 COALESCE(g.total_accurate,a.total_accurate) AS total_accurate,COALESCE(g.brier_score,a.brier_score) AS brier_score,
 COALESCE(g.graded_at,a.settled_at) AS settled_at,a.spread_clv,a.total_clv,a.prob_clv,g.result_id
FROM sports_accuracy a LEFT JOIN sports_current_results r ON r.game_id=a.game_id
LEFT JOIN sports_grade_revisions g ON g.result_id=r.id AND g.prediction_version_id=a.prediction_version_id;
