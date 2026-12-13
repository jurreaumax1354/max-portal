-- Private synthetic assessments only. Never infer evidence for existing predictions.
CREATE TABLE sports_pregame_assessments (
  id TEXT PRIMARY KEY NOT NULL,
  game_id TEXT NOT NULL REFERENCES sports_games(id),
  created_at TEXT NOT NULL,
  decision TEXT NOT NULL CHECK(decision IN ('abstain','fixture-forecast')),
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
  snapshot_hash TEXT NOT NULL CHECK(length(snapshot_hash)=64),
  prediction_version_id TEXT UNIQUE REFERENCES sports_prediction_versions(id),
  simulation_id TEXT UNIQUE REFERENCES sports_simulations(id),
  input_json TEXT, input_hash TEXT, output_json TEXT, output_hash TEXT,
  CHECK((decision='abstain' AND prediction_version_id IS NULL AND simulation_id IS NULL
    AND input_json IS NULL AND input_hash IS NULL AND output_json IS NULL AND output_hash IS NULL
    AND json_type(snapshot,'$.reason') IS 'text' AND length(trim(json_extract(snapshot,'$.reason')))>0)
    OR (decision='fixture-forecast' AND prediction_version_id IS NOT NULL AND simulation_id IS NOT NULL
    AND input_json IS NOT NULL AND json_valid(input_json) AND input_hash IS NOT NULL AND length(input_hash)=64
    AND output_json IS NOT NULL AND json_valid(output_json) AND output_hash IS NOT NULL AND length(output_hash)=64))
);
CREATE INDEX sports_pregame_game ON sports_pregame_assessments(game_id,created_at);
CREATE TRIGGER sports_pregame_guard BEFORE INSERT ON sports_pregame_assessments
WHEN EXISTS (SELECT 1 FROM sports_pregame_assessments WHERE id=NEW.id OR prediction_version_id=NEW.prediction_version_id OR simulation_id=NEW.simulation_id)
 OR NOT EXISTS (SELECT 1 FROM sports_games g WHERE g.id=NEW.game_id AND g.status='scheduled'
    AND julianday(NEW.created_at)<julianday(g.game_date) AND json_extract(NEW.snapshot,'$.game.id')=g.id
    AND json_extract(NEW.snapshot,'$.game.leagueId')=g.league_id AND json_extract(NEW.snapshot,'$.game.season')=g.season
    AND json_extract(NEW.snapshot,'$.game.kickoff')=g.game_date AND json_extract(NEW.snapshot,'$.game.home')=g.home_team_id
    AND json_extract(NEW.snapshot,'$.game.away')=g.away_team_id AND json_extract(NEW.snapshot,'$.id')=NEW.id
    AND json_extract(NEW.snapshot,'$.decision')=NEW.decision AND json_extract(NEW.snapshot,'$.createdAt')=NEW.created_at)
 OR (NEW.decision='fixture-forecast' AND NOT EXISTS (
    SELECT 1 FROM sports_prediction_versions v JOIN sports_predictions p ON p.id=v.prediction_id
    JOIN sports_simulations s ON s.id=p.simulation_id WHERE v.id=NEW.prediction_version_id AND s.id=NEW.simulation_id
    AND v.game_id=NEW.game_id AND p.game_id=NEW.game_id AND s.game_id=NEW.game_id
    AND v.created_at=NEW.created_at AND s.created_at=NEW.created_at
    AND json_extract(NEW.input_json,'$.predictionId')=p.id AND json_extract(NEW.input_json,'$.snapshotHash')=NEW.snapshot_hash
    AND json_extract(NEW.input_json,'$.seed')=s.seed AND json_extract(NEW.input_json,'$.runs')=s.runs
    AND json_extract(NEW.input_json,'$.version')=s.algorithm_version))
BEGIN SELECT RAISE(ABORT,'Invalid pregame lineage'); END;
CREATE TABLE sports_replay_verifications (
  assessment_id TEXT PRIMARY KEY NOT NULL REFERENCES sports_pregame_assessments(id),
  status TEXT NOT NULL CHECK(status IN ('verified','failed')),
  checked_at TEXT NOT NULL,
  computed_hash TEXT,
  failure TEXT,
  CHECK((status='verified' AND computed_hash IS NOT NULL AND failure IS NULL) OR (status='failed' AND failure IS NOT NULL))
);
CREATE TRIGGER sports_replay_guard BEFORE INSERT ON sports_replay_verifications
WHEN EXISTS (SELECT 1 FROM sports_replay_verifications WHERE assessment_id=NEW.assessment_id AND
 (status<>NEW.status OR computed_hash IS NOT NEW.computed_hash OR failure IS NOT NEW.failure OR checked_at<>NEW.checked_at))
 OR NOT EXISTS (SELECT 1 FROM sports_pregame_assessments WHERE id=NEW.assessment_id AND decision='fixture-forecast'
 AND (NEW.status='failed' OR output_hash=NEW.computed_hash))
BEGIN SELECT RAISE(ABORT,'Invalid replay'); END;
CREATE TRIGGER sports_pregame_log AFTER INSERT ON sports_pregame_assessments BEGIN
 INSERT INTO sports_governance_log(event_type,entity_id,created_at) VALUES('pregame.'||NEW.decision,NEW.id,NEW.created_at);
END;
CREATE TRIGGER sports_replay_log AFTER INSERT ON sports_replay_verifications BEGIN
 INSERT INTO sports_governance_log(event_type,entity_id,created_at) VALUES('replay.'||NEW.status,NEW.assessment_id,NEW.checked_at);
END;
CREATE TRIGGER sports_pregame_no_update BEFORE UPDATE ON sports_pregame_assessments BEGIN SELECT RAISE(ABORT,'Immutable assessment'); END;
CREATE TRIGGER sports_pregame_no_delete BEFORE DELETE ON sports_pregame_assessments BEGIN SELECT RAISE(ABORT,'Immutable assessment'); END;
CREATE TRIGGER sports_replay_no_update BEFORE UPDATE ON sports_replay_verifications BEGIN SELECT RAISE(ABORT,'Immutable replay'); END;
CREATE TRIGGER sports_replay_no_delete BEFORE DELETE ON sports_replay_verifications BEGIN SELECT RAISE(ABORT,'Immutable replay'); END;
