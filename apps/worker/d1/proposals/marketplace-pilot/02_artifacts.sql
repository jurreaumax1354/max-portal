-- Trusted local publisher inputs only. Each new publication needs a fresh revision.
CREATE TABLE marketplace_manifests (
 version TEXT PRIMARY KEY NOT NULL CHECK(length(version)>0),
 release_id TEXT NOT NULL REFERENCES marketplace_releases(id),
 offer_id TEXT NOT NULL REFERENCES marketplace_offers(id),
 revision INTEGER NOT NULL,
 publisher TEXT NOT NULL,
 approval TEXT NOT NULL UNIQUE CHECK(length(approval)>0),
 approved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 namespace TEXT NOT NULL CHECK(length(namespace)>0),
 object_key TEXT NOT NULL CHECK(length(object_key)>0),
 generation TEXT NOT NULL CHECK(length(generation)>0),
 digest TEXT NOT NULL CHECK(length(digest)=64 AND digest NOT GLOB '*[^0-9a-f]*'),
 bytes INTEGER NOT NULL CHECK(typeof(bytes)='integer' AND bytes BETWEEN 1 AND 4194304),
 UNIQUE(offer_id,revision), UNIQUE(namespace,object_key,generation)
);
-- statement
CREATE TRIGGER pilot_publish BEFORE INSERT ON marketplace_manifests
WHEN NOT EXISTS(SELECT 1 FROM marketplace_offers o JOIN marketplace_releases r ON r.id=o.release_id
 WHERE o.id=NEW.offer_id AND o.revision=NEW.revision AND r.id=NEW.release_id AND r.creator_id=NEW.publisher
 AND r.withdrawn_at IS NULL)
 OR EXISTS(SELECT 1 FROM marketplace_manifests WHERE version=NEW.version OR approval=NEW.approval
 OR (offer_id=NEW.offer_id AND revision=NEW.revision)
 OR (namespace=NEW.namespace AND object_key=NEW.object_key AND generation=NEW.generation))
BEGIN SELECT RAISE(ABORT,'Invalid or reused artifact identity'); END;
-- statement
CREATE TRIGGER pilot_manifest_update BEFORE UPDATE ON marketplace_manifests
BEGIN SELECT RAISE(ABORT,'Immutable manifest'); END;
-- statement
CREATE TRIGGER pilot_manifest_delete BEFORE DELETE ON marketplace_manifests
BEGIN SELECT RAISE(ABORT,'Immutable manifest'); END;
-- statement
CREATE TABLE marketplace_revocations(version TEXT PRIMARY KEY NOT NULL REFERENCES marketplace_manifests(version),
 revoked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
-- statement
CREATE TRIGGER pilot_revocation_delete BEFORE DELETE ON marketplace_revocations
BEGIN SELECT RAISE(ABORT,'Permanent revocation'); END;
-- statement
CREATE TRIGGER pilot_revocation_update BEFORE UPDATE ON marketplace_revocations
BEGIN SELECT RAISE(ABORT,'Permanent revocation'); END;
-- statement
DROP VIEW marketplace_current_offers;
-- statement
CREATE VIEW marketplace_current_offers AS
SELECT o.release_id,o.qualification,o.starts_at,o.ends_at,r.withdrawn_at,r.published_at,r.price_minor,r.currency,
 json_object('offerId',o.id,'revision',o.revision,'releaseId',o.release_id,'productId',r.product_id,
 'creatorId',c.id,'releaseTitle',r.title,'creatorDisplayName',c.name,'priceMinor',r.price_minor,'currency',r.currency,
 'qualification',o.qualification,'publication',CASE WHEN r.withdrawn_at IS NULL THEN 'published' ELSE 'withdrawn' END,
 'fulfillmentKind','virtual','startsAt',o.starts_at,'endsAt',o.ends_at,
 'artifactVersionId',m.version,'digestAlgorithm','SHA-256','byteDigest',m.digest,'byteLength',m.bytes,
 'byteRepresentation','identity','manifestSchemaVersion',1) AS terms
FROM marketplace_offers o JOIN marketplace_releases r ON r.id=o.release_id JOIN marketplace_creators c ON c.id=r.creator_id
JOIN marketplace_manifests m ON m.release_id=r.id AND m.publisher=c.id AND m.offer_id=o.id AND m.revision=o.revision
WHERE NOT EXISTS(SELECT 1 FROM marketplace_revocations WHERE version=m.version);
-- statement
CREATE TRIGGER pilot_pin BEFORE INSERT ON marketplace_orders
WHEN NOT EXISTS(SELECT 1 FROM marketplace_current_offers v JOIN marketplace_offer_reviews q
 ON q.release_id=v.release_id AND q.terms=v.terms
 WHERE q.ref_hash=NEW.review_ref_hash AND q.customer_id=NEW.customer_id AND q.release_id=NEW.release_id
 AND q.terms=NEW.accepted_terms AND NEW.price_minor=v.price_minor AND NEW.currency=v.currency)
BEGIN SELECT RAISE(ABORT,'Missing reviewed artifact'); END;
-- statement
CREATE TABLE marketplace_retrievals (
 grant_hash TEXT PRIMARY KEY NOT NULL,
 order_id TEXT NOT NULL REFERENCES marketplace_orders(id),
 version TEXT NOT NULL REFERENCES marketplace_manifests(version),
 expires INTEGER NOT NULL,
 authorized_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- statement
CREATE TABLE marketplace_retrieval_events (
 grant_hash TEXT NOT NULL REFERENCES marketplace_retrievals(grant_hash),
 attempt TEXT NOT NULL,
 stage TEXT NOT NULL,
 recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 observed_digest TEXT,
 PRIMARY KEY(attempt,stage)
);
-- statement
-- Re-evaluate local permission at the audit/download write boundary.
CREATE TRIGGER pilot_response BEFORE INSERT ON marketplace_retrieval_events
WHEN NEW.stage='RESPONSE_PREPARED' AND NOT EXISTS (
 SELECT 1 FROM marketplace_retrievals g
 JOIN marketplace_orders o ON o.id=g.order_id
 JOIN customer_library l ON l.customer_id=o.customer_id AND l.release_id=o.release_id
 JOIN marketplace_releases r ON r.id=o.release_id
 JOIN marketplace_retrieval_events e ON e.grant_hash=g.grant_hash AND e.attempt=NEW.attempt
 WHERE g.grant_hash=NEW.grant_hash AND g.expires>unixepoch('subsec')*1000
 AND o.status='paid' AND r.withdrawn_at IS NULL
 AND g.version=json_extract(o.accepted_terms,'$.artifactVersionId')
 AND e.stage='STORAGE_BYTES_VERIFIED' AND e.observed_digest=json_extract(o.accepted_terms,'$.byteDigest')
 AND NOT EXISTS(SELECT 1 FROM marketplace_revocations WHERE version=g.version)
)
BEGIN SELECT RAISE(ABORT,'Retrieval permission no longer valid'); END;
