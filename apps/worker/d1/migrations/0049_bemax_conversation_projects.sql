CREATE TABLE IF NOT EXISTS bemax_conversation_projects (
  project_id TEXT PRIMARY KEY REFERENCES orchestration_max_layer(project_id),
  conversation_id TEXT NOT NULL REFERENCES bemax_conversations(id)
);
CREATE INDEX IF NOT EXISTS bemax_conversation_projects_lookup ON bemax_conversation_projects(conversation_id, project_id);
