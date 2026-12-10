-- New forecasts retain their simulation inputs and immutable version history.
ALTER TABLE sports_simulations ADD COLUMN score_variance REAL;
ALTER TABLE sports_simulations ADD COLUMN confidence REAL;
ALTER TABLE sports_simulations ADD COLUMN algorithm_version TEXT;
ALTER TABLE sports_predictions ADD COLUMN simulation_id TEXT REFERENCES sports_simulations(id);

CREATE TABLE sports_governance_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TRIGGER sports_simulation_record AFTER INSERT ON sports_simulations BEGIN
  INSERT INTO sports_governance_log(event_type,entity_id,created_at) VALUES('simulation.created',NEW.id,NEW.created_at);
END;
CREATE TRIGGER sports_simulation_immutable_update BEFORE UPDATE ON sports_simulations BEGIN SELECT RAISE(ABORT, 'Simulation records are immutable'); END;
CREATE TRIGGER sports_simulation_immutable_delete BEFORE DELETE ON sports_simulations BEGIN SELECT RAISE(ABORT, 'Simulation records are immutable'); END;
CREATE TRIGGER sports_prediction_version_record AFTER INSERT ON sports_predictions BEGIN
  INSERT INTO sports_prediction_versions(id,prediction_id,game_id,version_number,model_version,home_win_probability,away_win_probability,projected_spread,projected_total,projected_home_score,projected_away_score,confidence,created_at)
  VALUES('pred_version_' || NEW.id,NEW.id,NEW.game_id,NEW.version_number,NEW.model_version,NEW.home_win_probability,NEW.away_win_probability,NEW.projected_spread,NEW.projected_total,NEW.projected_home_score,NEW.projected_away_score,NEW.confidence,NEW.created_at);
  INSERT INTO sports_governance_log(event_type,entity_id,created_at) VALUES('prediction.created',NEW.id,NEW.created_at);
END;
CREATE TRIGGER sports_prediction_immutable BEFORE UPDATE ON sports_predictions
WHEN NEW.id IS NOT OLD.id OR NEW.game_id IS NOT OLD.game_id OR NEW.model_version IS NOT OLD.model_version OR NEW.version_number IS NOT OLD.version_number OR NEW.home_win_probability IS NOT OLD.home_win_probability OR NEW.away_win_probability IS NOT OLD.away_win_probability OR NEW.projected_spread IS NOT OLD.projected_spread OR NEW.projected_total IS NOT OLD.projected_total OR NEW.projected_home_score IS NOT OLD.projected_home_score OR NEW.projected_away_score IS NOT OLD.projected_away_score OR NEW.confidence IS NOT OLD.confidence OR NEW.created_at IS NOT OLD.created_at OR NEW.simulation_id IS NOT OLD.simulation_id OR NEW.active > OLD.active
BEGIN SELECT RAISE(ABORT, 'Prediction snapshots are immutable'); END;
CREATE TRIGGER sports_prediction_deactivated AFTER UPDATE OF active ON sports_predictions WHEN OLD.active=1 AND NEW.active=0 BEGIN
  INSERT INTO sports_governance_log(event_type,entity_id,created_at) VALUES('prediction.superseded',NEW.id,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
END;
CREATE TRIGGER sports_prediction_no_delete BEFORE DELETE ON sports_predictions BEGIN SELECT RAISE(ABORT, 'Prediction records are immutable'); END;
CREATE TRIGGER sports_version_no_update BEFORE UPDATE ON sports_prediction_versions BEGIN SELECT RAISE(ABORT, 'Prediction versions are immutable'); END;
CREATE TRIGGER sports_version_no_delete BEFORE DELETE ON sports_prediction_versions BEGIN SELECT RAISE(ABORT, 'Prediction versions are immutable'); END;
CREATE TRIGGER sports_log_no_update BEFORE UPDATE ON sports_governance_log BEGIN SELECT RAISE(ABORT, 'Governance log is immutable'); END;
CREATE TRIGGER sports_log_no_delete BEFORE DELETE ON sports_governance_log BEGIN SELECT RAISE(ABORT, 'Governance log is immutable'); END;
