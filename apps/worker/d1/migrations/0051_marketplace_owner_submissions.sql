CREATE TABLE marketplace_owner_submissions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  request_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('game','app','art','asset','media','course','framework')),
  price_minor INTEGER NOT NULL CHECK(price_minor >= 0 AND price_minor <= 1000000),
  currency TEXT NOT NULL CHECK(currency='USD'),
  file_name TEXT NOT NULL,
  file_bytes INTEGER NOT NULL CHECK(file_bytes > 0 AND file_bytes <= 131072),
  content_sha256 TEXT NOT NULL,
  content_base64 TEXT NOT NULL,
  rights_confirmed INTEGER NOT NULL CHECK(rights_confirmed=1),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','withdrawn')),
  review_note TEXT,
  reviewed_by TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  UNIQUE(owner_id, request_key)
);
CREATE INDEX marketplace_owner_submissions_customer ON marketplace_owner_submissions(owner_id,created_at);
CREATE INDEX marketplace_owner_submissions_status ON marketplace_owner_submissions(status,created_at);
CREATE TABLE marketplace_owner_submission_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id TEXT NOT NULL REFERENCES marketplace_owner_submissions(id),
  actor TEXT NOT NULL,
  event_type TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER marketplace_owner_submitted AFTER INSERT ON marketplace_owner_submissions
BEGIN
  INSERT INTO marketplace_owner_submission_events(submission_id,actor,event_type) VALUES(NEW.id,NEW.owner_id,'submitted');
END;
CREATE TRIGGER marketplace_owner_reviewed AFTER UPDATE OF status ON marketplace_owner_submissions
WHEN OLD.status='pending' AND NEW.status IN ('approved','rejected')
BEGIN
  INSERT INTO marketplace_owner_submission_events(submission_id,actor,event_type,note) VALUES(NEW.id,NEW.reviewed_by,NEW.status,NEW.review_note);
END;
CREATE TRIGGER marketplace_owner_withdrawn AFTER UPDATE OF status ON marketplace_owner_submissions
WHEN OLD.status != 'withdrawn' AND NEW.status='withdrawn'
BEGIN
  INSERT INTO marketplace_owner_submission_events(submission_id,actor,event_type) VALUES(NEW.id,NEW.owner_id,'withdrawn');
END;
