-- Quiesce the lab first. Refuse rollback of a nonempty journal.
CREATE TABLE IF NOT EXISTS _mmos_guard (n INTEGER CHECK(n=0));
INSERT INTO _mmos_guard SELECT COUNT(*) FROM mmos_evidence;
DROP TABLE mmos_evidence;
DROP TABLE _mmos_guard;
