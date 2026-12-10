CREATE TABLE IF NOT EXISTS _rollback_guard (ok INTEGER NOT NULL CHECK(ok=1));
DELETE FROM _rollback_guard;
INSERT INTO _rollback_guard SELECT CASE WHEN (SELECT COUNT(*) FROM orchestration_max_layer)=0 THEN 1 ELSE 0 END;
DROP TABLE _rollback_guard;
DROP TABLE orchestration_max_layer;
DELETE FROM d1_migrations WHERE name='0048_max_layer_discovery.sql';
