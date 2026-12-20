-- Only for an empty, isolated pilot. Once evidence exists, hold writes and recover forward.
CREATE TABLE _marketplace_review_rollback_guard (ok INTEGER NOT NULL CHECK(ok=1));
INSERT INTO _marketplace_review_rollback_guard
SELECT CASE WHEN EXISTS(SELECT 1 FROM marketplace_orders WHERE review_ref_hash IS NOT NULL OR checkout_started_at IS NOT NULL)
 OR EXISTS(SELECT 1 FROM marketplace_offer_reviews) OR EXISTS(SELECT 1 FROM marketplace_offers)
 THEN 0 ELSE 1 END;
DROP TABLE _marketplace_review_rollback_guard;
DROP TRIGGER marketplace_order_free_entitlement;
DROP TRIGGER marketplace_order_acceptance_immutable;
DROP TRIGGER marketplace_offer_revision;
DROP TRIGGER marketplace_offer_release_revision;
DROP TRIGGER marketplace_offer_creator_revision;
DROP VIEW marketplace_current_offers;
DROP INDEX marketplace_order_review_ref;
DROP TABLE marketplace_offer_reviews;
DROP TABLE marketplace_offers;
ALTER TABLE marketplace_orders DROP COLUMN checkout_claim_until;
ALTER TABLE marketplace_orders DROP COLUMN checkout_claim;
ALTER TABLE marketplace_orders DROP COLUMN checkout_started_at;
ALTER TABLE marketplace_orders DROP COLUMN checkout_return_url;
ALTER TABLE marketplace_orders DROP COLUMN accepted_at;
ALTER TABLE marketplace_orders DROP COLUMN reviewed_at;
ALTER TABLE marketplace_orders DROP COLUMN accepted_terms;
ALTER TABLE marketplace_orders DROP COLUMN review_ref_hash;
DELETE FROM d1_migrations WHERE name='0058_marketplace_reviewed_offers.sql';
