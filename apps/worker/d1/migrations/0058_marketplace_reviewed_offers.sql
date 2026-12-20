-- Additive pilot schema. No release is enrolled and no legacy order is rewritten.
CREATE TABLE marketplace_offers (
  id TEXT PRIMARY KEY NOT NULL,
  release_id TEXT NOT NULL UNIQUE REFERENCES marketplace_releases(id),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 9007199254740991),
  qualification TEXT NOT NULL CHECK(qualification IN ('eligible','preview_only','blocked')),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL CHECK(ends_at > starts_at)
);
CREATE UNIQUE INDEX marketplace_single_pilot_offer ON marketplace_offers(qualification) WHERE qualification='eligible';

CREATE TRIGGER marketplace_offer_revision BEFORE UPDATE ON marketplace_offers
WHEN NEW.id<>OLD.id OR NEW.release_id<>OLD.release_id OR NEW.revision<=OLD.revision
BEGIN SELECT RAISE(ABORT,'Offer identity is immutable and revision must advance'); END;

CREATE TRIGGER marketplace_offer_release_revision
AFTER UPDATE OF product_id,creator_id,title,price_minor,currency,published_at,withdrawn_at,type,artifact,digest,download_ref ON marketplace_releases
WHEN NEW.product_id IS NOT OLD.product_id OR NEW.creator_id IS NOT OLD.creator_id OR NEW.title IS NOT OLD.title
 OR NEW.price_minor IS NOT OLD.price_minor OR NEW.currency IS NOT OLD.currency OR NEW.published_at IS NOT OLD.published_at
 OR NEW.withdrawn_at IS NOT OLD.withdrawn_at OR NEW.type IS NOT OLD.type OR NEW.artifact IS NOT OLD.artifact
 OR NEW.digest IS NOT OLD.digest OR NEW.download_ref IS NOT OLD.download_ref
BEGIN UPDATE marketplace_offers SET revision=revision+1 WHERE release_id=NEW.id; END;

CREATE TRIGGER marketplace_offer_creator_revision AFTER UPDATE OF name ON marketplace_creators
WHEN NEW.name IS NOT OLD.name
BEGIN
 UPDATE marketplace_offers SET revision=revision+1 WHERE release_id IN (SELECT id FROM marketplace_releases WHERE creator_id=NEW.id);
END;

-- One canonical projection for quote, acceptance and checkout comparisons.
CREATE VIEW marketplace_current_offers AS
SELECT o.release_id,o.qualification,o.starts_at,o.ends_at,r.withdrawn_at,r.published_at,r.price_minor,r.currency,
 json_object('offerId',o.id,'revision',o.revision,'releaseId',o.release_id,'productId',r.product_id,
 'creatorId',c.id,'releaseTitle',r.title,'creatorDisplayName',c.name,'priceMinor',r.price_minor,'currency',r.currency,
 'qualification',o.qualification,'publication',CASE WHEN r.withdrawn_at IS NULL THEN 'published' ELSE 'withdrawn' END,
 'fulfillmentKind','virtual','startsAt',o.starts_at,'endsAt',o.ends_at) AS terms
FROM marketplace_offers o JOIN marketplace_releases r ON r.id=o.release_id JOIN marketplace_creators c ON c.id=r.creator_id;

CREATE TABLE marketplace_offer_reviews (
  ref_hash TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customer_accounts(id),
  release_id TEXT NOT NULL REFERENCES marketplace_releases(id),
  terms TEXT NOT NULL CHECK(json_valid(terms)),
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX marketplace_review_customer_time ON marketplace_offer_reviews(customer_id,issued_at);
CREATE INDEX marketplace_review_issued_at ON marketplace_offer_reviews(issued_at);
ALTER TABLE marketplace_orders ADD COLUMN review_ref_hash TEXT;
ALTER TABLE marketplace_orders ADD COLUMN accepted_terms TEXT CHECK(accepted_terms IS NULL OR json_valid(accepted_terms));
ALTER TABLE marketplace_orders ADD COLUMN reviewed_at INTEGER;
ALTER TABLE marketplace_orders ADD COLUMN accepted_at INTEGER;
ALTER TABLE marketplace_orders ADD COLUMN checkout_return_url TEXT;
ALTER TABLE marketplace_orders ADD COLUMN checkout_started_at INTEGER;
ALTER TABLE marketplace_orders ADD COLUMN checkout_claim TEXT;
ALTER TABLE marketplace_orders ADD COLUMN checkout_claim_until INTEGER;
CREATE UNIQUE INDEX marketplace_order_review_ref ON marketplace_orders(review_ref_hash) WHERE review_ref_hash IS NOT NULL;

CREATE TRIGGER marketplace_order_free_entitlement AFTER INSERT ON marketplace_orders
WHEN NEW.review_ref_hash IS NOT NULL AND NEW.price_minor=0 AND NEW.status='paid'
BEGIN
  INSERT INTO customer_library(customer_id,release_id) VALUES(NEW.customer_id,NEW.release_id)
  ON CONFLICT(customer_id,release_id) DO NOTHING;
END;

CREATE TRIGGER marketplace_order_acceptance_immutable
BEFORE UPDATE OF id,customer_id,release_id,price_minor,currency,review_ref_hash,accepted_terms,reviewed_at,accepted_at,checkout_return_url ON marketplace_orders
WHEN OLD.review_ref_hash IS NOT NULL OR NEW.review_ref_hash IS NOT NULL
BEGIN SELECT RAISE(ABORT,'Accepted order terms are immutable'); END;
