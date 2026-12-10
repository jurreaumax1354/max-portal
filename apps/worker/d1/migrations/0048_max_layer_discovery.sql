CREATE TABLE orchestration_max_layer (
  project_id TEXT PRIMARY KEY REFERENCES orchestration_projects(id),
  template TEXT NOT NULL CHECK(template = 'max-layer-discovery-v1'),
  raw_idea TEXT NOT NULL CHECK(length(trim(raw_idea)) BETWEEN 1 AND 2000),
  preferred_format TEXT NOT NULL CHECK(preferred_format IN (
    'auto', 'Book', 'Documentary', 'Essay Series', 'Research Project', 'Curriculum', 'Manifesto', 'Framework'
  ))
);
