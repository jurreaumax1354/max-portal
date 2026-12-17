-- Review only. Not part of the Wrangler migration directory.
-- One serial journal for a bounded private lab. No production evidence allowed.
CREATE TABLE mmos_evidence (
  seq INTEGER PRIMARY KEY CHECK(seq > 0),
  previous TEXT NOT NULL CHECK(length(previous)=64),
  digest TEXT NOT NULL UNIQUE CHECK(length(digest)=64),
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  event_id TEXT GENERATED ALWAYS AS (json_extract(payload,'$.event.id')) STORED NOT NULL UNIQUE,
  source_ref TEXT GENERATED ALWAYS AS (json_extract(payload,'$.event.source')) STORED NOT NULL UNIQUE,
  order_ref TEXT GENERATED ALWAYS AS (json_extract(payload,'$.event.orderId')) STORED NOT NULL,
  basis TEXT GENERATED ALWAYS AS (json_extract(payload,'$.event.basis')) STORED NOT NULL CHECK(basis IN ('synthetic','test')),
  approval TEXT GENERATED ALWAYS AS (json_extract(payload,'$.review.id')) STORED UNIQUE,
  CHECK(json_extract(payload,'$.event.kind') IS NOT NULL),
  CHECK(json_extract(payload,'$.event.kind') NOT IN ('refund','adjustment') OR
    (approval IS NOT NULL AND json_extract(payload,'$.review.actor') IS NOT NULL
      AND json_extract(payload,'$.actor') IS NOT NULL
      AND json_extract(payload,'$.review.actor') <> json_extract(payload,'$.actor')))
);
CREATE INDEX mmos_order_history ON mmos_evidence(order_ref,seq);
CREATE TRIGGER mmos_sequence BEFORE INSERT ON mmos_evidence
WHEN NEW.seq <> COALESCE((SELECT MAX(seq) FROM mmos_evidence),0)+1
  OR NEW.previous <> COALESCE((SELECT digest FROM mmos_evidence ORDER BY seq DESC LIMIT 1),printf('%064d',0))
  OR EXISTS(SELECT 1 FROM mmos_evidence WHERE event_id=json_extract(NEW.payload,'$.event.id')
    OR source_ref=json_extract(NEW.payload,'$.event.source') OR digest=NEW.digest
    OR approval=json_extract(NEW.payload,'$.review.id'))
BEGIN SELECT RAISE(ABORT,'stale or duplicate evidence'); END;
CREATE TRIGGER mmos_no_update BEFORE UPDATE ON mmos_evidence BEGIN SELECT RAISE(ABORT,'immutable evidence'); END;
CREATE TRIGGER mmos_no_delete BEFORE DELETE ON mmos_evidence BEGIN SELECT RAISE(ABORT,'immutable evidence'); END;
