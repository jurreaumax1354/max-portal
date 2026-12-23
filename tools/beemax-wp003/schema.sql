-- Only installed on a dedicated synthetic D1 database by the local runner.
CREATE TABLE IF NOT EXISTS wp003_plans (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES bemax_conversations(id),
  owner TEXT NOT NULL,
  session_id TEXT NOT NULL REFERENCES staff_sessions(id),
  prompt TEXT NOT NULL,
  left_count INTEGER NOT NULL CHECK(left_count BETWEEN 0 AND 999),
  right_count INTEGER NOT NULL CHECK(right_count BETWEEN 0 AND 999),
  expires_at INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('proposed','handoff','executing','cancelled','rejected','blocked','failed','verified')),
  project_id TEXT UNIQUE REFERENCES orchestration_projects(id),
  evidence TEXT CHECK(evidence IS NULL OR json_valid(evidence)),
  message TEXT
);
