-- Existing catalog records have unknown provenance; do not infer it from game dates.
ALTER TABLE sports_games ADD COLUMN source_id TEXT;
ALTER TABLE sports_games ADD COLUMN source_event_id TEXT;
ALTER TABLE sports_games ADD COLUMN source_updated_at TEXT;
ALTER TABLE sports_games ADD COLUMN ingested_at TEXT;
ALTER TABLE sports_games ADD COLUMN last_ingested_at TEXT;
