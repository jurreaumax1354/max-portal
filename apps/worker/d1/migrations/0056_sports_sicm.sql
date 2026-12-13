-- Synthetic NFL research only. There is deliberately no approval transition here.
CREATE TABLE sports_sicm_specs (
  version TEXT PRIMARY KEY NOT NULL,
  fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),
  body TEXT NOT NULL CHECK(json_valid(body) AND json_extract(body,'$.state') IS 'RESEARCH'
    AND json_extract(body,'$.version') IS version AND length(CAST(body AS BLOB)) <= 65536)
);
CREATE TABLE sports_sicm_assessments (
  id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=64),
  snapshot TEXT NOT NULL REFERENCES sports_matchup_snapshots(id),
  team TEXT NOT NULL,
  version TEXT NOT NULL REFERENCES sports_sicm_specs(version),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  body TEXT NOT NULL CHECK(json_valid(body) AND length(CAST(body AS BLOB)) <= 65536
    AND json_extract(body,'$.scope') IS 'SYNTHETIC_RESEARCH'
    AND json_extract(body,'$.snapshotId') IS snapshot AND json_extract(body,'$.team') IS team
    AND json_extract(body,'$.version') IS version)
);
CREATE INDEX sports_sicm_history ON sports_sicm_assessments(snapshot,team,version);
CREATE TRIGGER sicm_spec_insert BEFORE INSERT ON sports_sicm_specs
 WHEN EXISTS(SELECT 1 FROM sports_sicm_specs WHERE version=NEW.version)
 BEGIN SELECT RAISE(ABORT,'immutable specification'); END;
CREATE TRIGGER sicm_spec_update BEFORE UPDATE ON sports_sicm_specs BEGIN SELECT RAISE(ABORT,'immutable specification'); END;
CREATE TRIGGER sicm_spec_delete BEFORE DELETE ON sports_sicm_specs BEGIN SELECT RAISE(ABORT,'immutable specification'); END;
CREATE TRIGGER sicm_assessment_insert BEFORE INSERT ON sports_sicm_assessments
 WHEN EXISTS(SELECT 1 FROM sports_sicm_assessments WHERE id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'immutable assessment'); END;
CREATE TRIGGER sicm_assessment_update BEFORE UPDATE ON sports_sicm_assessments BEGIN SELECT RAISE(ABORT,'immutable assessment'); END;
CREATE TRIGGER sicm_assessment_delete BEFORE DELETE ON sports_sicm_assessments BEGIN SELECT RAISE(ABORT,'immutable assessment'); END;
