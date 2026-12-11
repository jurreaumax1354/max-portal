CREATE TABLE IF NOT EXISTS _rollback_guard (ok INTEGER NOT NULL CHECK(ok=1));
DELETE FROM _rollback_guard;
INSERT INTO _rollback_guard SELECT CASE WHEN (SELECT COUNT(*) FROM bemax_conversation_projects)=0 THEN 1 ELSE 0 END;
DROP TABLE _rollback_guard;
DROP TABLE bemax_conversation_projects;
DELETE FROM d1_migrations WHERE name='0049_bemax_conversation_projects.sql';
