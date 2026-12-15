-- Grants are provisioned outside the consumer. Each binds one immutable snapshot.
CREATE TABLE sports_review_grants(
 id TEXT PRIMARY KEY NOT NULL, tenant TEXT NOT NULL, subject TEXT NOT NULL, origin TEXT NOT NULL,
 snapshot TEXT NOT NULL REFERENCES sports_matchup_snapshots(id), expires INTEGER NOT NULL,
 revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN (0,1)), monitor INTEGER NOT NULL DEFAULT 0 CHECK(monitor IN (0,1)),
 UNIQUE(tenant,subject,snapshot));
CREATE INDEX sports_grant_actor ON sports_review_grants(subject,origin,expires);
CREATE TABLE sports_investigations(id TEXT PRIMARY KEY NOT NULL, grant_id TEXT NOT NULL REFERENCES sports_review_grants(id),
 name TEXT NOT NULL, digest TEXT NOT NULL, state TEXT NOT NULL CHECK(json_valid(state) AND length(CAST(state AS BLOB))<=32768), created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX sports_investigation_owner ON sports_investigations(grant_id,created);
CREATE TABLE sports_review_audit(id INTEGER PRIMARY KEY, actor TEXT NOT NULL, grant_id TEXT, action TEXT NOT NULL, status INTEGER NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TRIGGER sports_review_audit_update BEFORE UPDATE ON sports_review_audit BEGIN SELECT RAISE(ABORT,'immutable review audit'); END;
CREATE TRIGGER sports_review_audit_delete BEFORE DELETE ON sports_review_audit BEGIN SELECT RAISE(ABORT,'immutable review audit'); END;
CREATE TRIGGER sports_review_grant_identity BEFORE UPDATE ON sports_review_grants WHEN NEW.id<>OLD.id OR NEW.subject<>OLD.subject OR NEW.snapshot<>OLD.snapshot OR NEW.tenant<>OLD.tenant OR NEW.origin<>OLD.origin OR OLD.revoked=1 BEGIN SELECT RAISE(ABORT,'immutable grant scope'); END;
CREATE TRIGGER sports_investigations_update BEFORE UPDATE ON sports_investigations BEGIN SELECT RAISE(ABORT,'immutable investigation'); END;
CREATE TRIGGER sports_investigations_delete BEFORE DELETE ON sports_investigations BEGIN SELECT RAISE(ABORT,'immutable investigation'); END;
CREATE TRIGGER sports_investigations_replace BEFORE INSERT ON sports_investigations WHEN EXISTS(SELECT 1 FROM sports_investigations WHERE id=NEW.id) BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER sports_review_audit_replace BEFORE INSERT ON sports_review_audit WHEN EXISTS(SELECT 1 FROM sports_review_audit WHERE id=NEW.id) BEGIN SELECT RAISE(ABORT,'immutable review audit'); END;
