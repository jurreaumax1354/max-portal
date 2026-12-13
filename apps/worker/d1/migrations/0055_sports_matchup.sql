-- Private catalog extensions. No reconstruction from mutable current rosters.
CREATE TABLE sports_event_log (
  id TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL, event TEXT NOT NULL,
  game TEXT REFERENCES sports_games(id),
  method TEXT NOT NULL CHECK(method IN ('catalog','deterministic','established','candidate','conflict','unresolved')),
  slot TEXT NOT NULL, observed TEXT NOT NULL,
  body TEXT NOT NULL CHECK(json_valid(body) AND length(CAST(body AS BLOB)) <= 65536),
  CHECK((game IS NOT NULL) = (method IN ('catalog','deterministic','established'))),
  UNIQUE(id,game)
);
CREATE UNIQUE INDEX sports_event_binding ON sports_event_log(provider,event) WHERE method IN ('catalog','deterministic');
CREATE UNIQUE INDEX sports_provider_game ON sports_event_log(provider,game) WHERE method IN ('catalog','deterministic');
CREATE UNIQUE INDEX sports_event_anchor ON sports_event_log(game) WHERE method='catalog';
CREATE UNIQUE INDEX sports_event_slot ON sports_event_log(slot) WHERE method='catalog';
CREATE INDEX sports_event_lookup ON sports_event_log(game,observed);
CREATE VIEW sports_provider_history AS SELECT provider,event,game,min(observed) AS first_observed,max(observed) AS last_observed FROM sports_event_log WHERE game IS NOT NULL GROUP BY provider,event,game;
CREATE TABLE sports_matchup_observations (
  id TEXT PRIMARY KEY NOT NULL, game TEXT NOT NULL, receipt TEXT NOT NULL,
  body TEXT NOT NULL CHECK(json_valid(body) AND length(CAST(body AS BLOB)) <= 65536),
  FOREIGN KEY(receipt,game) REFERENCES sports_event_log(id,game)
);
CREATE INDEX sports_matchup_game ON sports_matchup_observations(game,id);
CREATE TABLE sports_matchup_snapshots (
  id TEXT PRIMARY KEY NOT NULL, game TEXT NOT NULL REFERENCES sports_games(id), cutoff TEXT NOT NULL,
  body TEXT NOT NULL CHECK(json_valid(body) AND length(CAST(body AS BLOB)) <= 65536)
);
CREATE INDEX sports_matchup_cutoff ON sports_matchup_snapshots(game,cutoff);
CREATE TRIGGER sports_event_log_UPDATE BEFORE UPDATE ON sports_event_log BEGIN SELECT RAISE(ABORT,'immutable matchup record'); END;
CREATE TRIGGER sports_event_log_DELETE BEFORE DELETE ON sports_event_log BEGIN SELECT RAISE(ABORT,'immutable matchup record'); END;
CREATE TRIGGER sports_event_log_INSERT BEFORE INSERT ON sports_event_log WHEN EXISTS(SELECT 1 FROM sports_event_log WHERE id=NEW.id OR (NEW.method IN ('catalog','deterministic') AND method IN ('catalog','deterministic') AND provider=NEW.provider AND (event=NEW.event OR game=NEW.game)) OR (NEW.method='catalog' AND method='catalog' AND (game=NEW.game OR slot=NEW.slot))) BEGIN SELECT RAISE(ABORT,'immutable matchup record'); END;
CREATE TRIGGER sports_matchup_observations_UPDATE BEFORE UPDATE ON sports_matchup_observations BEGIN SELECT RAISE(ABORT,'immutable matchup record'); END;
CREATE TRIGGER sports_matchup_observations_DELETE BEFORE DELETE ON sports_matchup_observations BEGIN SELECT RAISE(ABORT,'immutable matchup record'); END;
CREATE TRIGGER sports_matchup_observations_INSERT BEFORE INSERT ON sports_matchup_observations WHEN EXISTS(SELECT 1 FROM sports_matchup_observations WHERE id=NEW.id) BEGIN SELECT RAISE(ABORT,'immutable matchup record'); END;
CREATE TRIGGER sports_matchup_snapshots_UPDATE BEFORE UPDATE ON sports_matchup_snapshots BEGIN SELECT RAISE(ABORT,'immutable matchup record'); END;
CREATE TRIGGER sports_matchup_snapshots_DELETE BEFORE DELETE ON sports_matchup_snapshots BEGIN SELECT RAISE(ABORT,'immutable matchup record'); END;
CREATE TRIGGER sports_matchup_snapshots_INSERT BEFORE INSERT ON sports_matchup_snapshots WHEN EXISTS(SELECT 1 FROM sports_matchup_snapshots WHERE id=NEW.id) BEGIN SELECT RAISE(ABORT,'immutable matchup record'); END;
