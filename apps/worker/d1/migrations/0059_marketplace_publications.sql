-- A revision snapshots one explicitly approved upload. No link to payable releases.
CREATE TABLE marketplace_listing_revisions (
 listing_id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision>0),
 source TEXT NOT NULL CHECK(source IN ('owner','seller')), submission_id TEXT NOT NULL,
 title TEXT NOT NULL, summary TEXT NOT NULL, category TEXT NOT NULL,
 price_minor INTEGER NOT NULL, currency TEXT NOT NULL, attribution TEXT NOT NULL,
 source_digest TEXT NOT NULL, media_id TEXT NOT NULL UNIQUE, media_digest TEXT NOT NULL,
 derivative BLOB NOT NULL, publisher TEXT NOT NULL, published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(listing_id,revision), UNIQUE(source,submission_id)
);
CREATE TABLE marketplace_listing_events (
 listing_id TEXT NOT NULL, revision INTEGER NOT NULL, actor TEXT NOT NULL,
 event TEXT NOT NULL CHECK(event IN ('published','withdrawn')), at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(listing_id,revision,event),
 FOREIGN KEY(listing_id,revision) REFERENCES marketplace_listing_revisions(listing_id,revision)
);
CREATE TRIGGER marketplace_publish AFTER INSERT ON marketplace_listing_revisions BEGIN
 INSERT INTO marketplace_listing_events(listing_id,revision,actor,event)
 VALUES(NEW.listing_id,NEW.revision,NEW.publisher,'published');
END;

CREATE VIEW marketplace_current_listings AS
 SELECT r.* FROM marketplace_listing_revisions r
 WHERE NOT EXISTS (SELECT 1 FROM marketplace_listing_revisions n WHERE n.listing_id=r.listing_id AND n.revision>r.revision)
 AND NOT EXISTS (SELECT 1 FROM marketplace_listing_events e WHERE e.listing_id=r.listing_id AND e.revision=r.revision AND e.event='withdrawn')
 AND ((r.source='owner' AND EXISTS(SELECT 1 FROM marketplace_owner_submissions s WHERE s.id=r.submission_id AND s.status='approved' AND s.content_sha256=r.source_digest AND s.rights_confirmed=1))
 OR (r.source='seller' AND EXISTS(SELECT 1 FROM marketplace_seller_submissions s WHERE s.id=r.submission_id AND s.status='approved' AND s.content_sha256=r.source_digest AND s.rights_confirmed=1)));
CREATE VIEW marketplace_public_media AS SELECT media_id,media_digest,derivative FROM marketplace_current_listings;

CREATE TABLE marketplace_opportunities (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customer_accounts(id),
 listing_id TEXT NOT NULL, revision INTEGER NOT NULL, request_key TEXT NOT NULL,
 submission TEXT NOT NULL, team TEXT NOT NULL, created_at TEXT NOT NULL,
 UNIQUE(customer_id,request_key),
 FOREIGN KEY(listing_id,revision) REFERENCES marketplace_listing_revisions(listing_id,revision)
);
CREATE INDEX marketplace_intake_rate ON marketplace_opportunities(customer_id,created_at);
CREATE TABLE marketplace_opportunity_activity (
 opportunity_id TEXT NOT NULL REFERENCES marketplace_opportunities(id), version INTEGER NOT NULL,
 stage TEXT NOT NULL CHECK(stage IN ('received','assessed','routed','follow-up','closed','withdrawn')),
 team TEXT NOT NULL CHECK(team IN ('MAX-ART','MAX-COMMERCE')),
 actor TEXT NOT NULL, note TEXT NOT NULL, at TEXT NOT NULL,
 PRIMARY KEY(opportunity_id,version)
);
CREATE TRIGGER marketplace_receive AFTER INSERT ON marketplace_opportunities BEGIN
 INSERT INTO marketplace_opportunity_activity VALUES(NEW.id,1,'received',NEW.team,NEW.customer_id,'',NEW.created_at);
END;
