-- Private, synthetic rehearsals only. Roll back the route, retaining evidence.
CREATE TABLE sports_paper_events (
  governor TEXT NOT NULL,
  run TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 128),
  request_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  policy TEXT NOT NULL,
  command TEXT NOT NULL CHECK(json_valid(command)),
  PRIMARY KEY(governor,run,revision),
  UNIQUE(governor,run,request_id)
);
CREATE TRIGGER sports_paper_update BEFORE UPDATE ON sports_paper_events BEGIN SELECT RAISE(ABORT,'immutable paper evidence'); END;
CREATE TRIGGER sports_paper_delete BEFORE DELETE ON sports_paper_events BEGIN SELECT RAISE(ABORT,'immutable paper evidence'); END;
CREATE TRIGGER sports_paper_replace BEFORE INSERT ON sports_paper_events WHEN EXISTS(SELECT 1 FROM sports_paper_events WHERE governor=NEW.governor AND run=NEW.run AND (revision=NEW.revision OR request_id=NEW.request_id)) BEGIN SELECT RAISE(IGNORE); END;
