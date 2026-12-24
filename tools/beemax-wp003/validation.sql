CREATE TABLE IF NOT EXISTS wp004_validation (
  step TEXT PRIMARY KEY REFERENCES orchestration_steps(id),
  proposal TEXT NOT NULL REFERENCES wp003_plans(id),
  host TEXT NOT NULL,
  scope TEXT NOT NULL,
  checked TEXT NOT NULL,
  lease TEXT NOT NULL,
  expiry INTEGER NOT NULL
)
