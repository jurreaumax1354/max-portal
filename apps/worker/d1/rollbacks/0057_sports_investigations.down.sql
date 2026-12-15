CREATE TABLE IF NOT EXISTS _rollback_guard (ok INTEGER NOT NULL CHECK(ok=1));
DELETE FROM _rollback_guard;
INSERT INTO _rollback_guard SELECT NOT EXISTS(SELECT 1 FROM sports_review_grants) AND NOT EXISTS(SELECT 1 FROM sports_investigations) AND NOT EXISTS(SELECT 1 FROM sports_review_audit);
DROP TABLE _rollback_guard;
DROP TABLE sports_investigations;
DROP TABLE sports_review_grants;
DROP TABLE sports_review_audit;
DELETE FROM d1_migrations WHERE name='0057_sports_investigations.sql';
