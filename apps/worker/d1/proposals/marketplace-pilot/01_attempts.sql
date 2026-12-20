-- Local pilot only. The immutable reviewed order is also the idempotency key.
CREATE TABLE marketplace_attempts (
 order_id TEXT PRIMARY KEY NOT NULL REFERENCES marketplace_orders(id),
 started INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('ready','unknown','unavailable','no_match','observed','linked','conflict')),
 observed_ref TEXT,
 checked INTEGER NOT NULL DEFAULT 0
);
-- statement
CREATE TABLE marketplace_attempt_events (
 order_id TEXT NOT NULL REFERENCES marketplace_attempts(order_id),
 recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 outcome TEXT NOT NULL,
 evidence TEXT
);
-- statement
-- Pre-pilot orders have no trustworthy artifact identity. Leave them untouched.
CREATE TRIGGER pilot_legacy_hold BEFORE UPDATE ON marketplace_orders
WHEN json_extract(OLD.accepted_terms,'$.artifactVersionId') IS NULL
BEGIN SELECT RAISE(IGNORE); END;
-- statement
CREATE TRIGGER pilot_retry AFTER UPDATE OF checkout_claim ON marketplace_orders
WHEN NEW.checkout_claim IS NOT NULL AND OLD.checkout_started_at IS NOT NULL
BEGIN
 UPDATE marketplace_attempts SET state='unknown' WHERE order_id=NEW.id AND state='linked';
END;
-- statement
CREATE TRIGGER pilot_attempt AFTER UPDATE OF checkout_started_at ON marketplace_orders
WHEN OLD.checkout_started_at IS NULL AND NEW.checkout_started_at IS NOT NULL AND NEW.review_ref_hash IS NOT NULL
BEGIN
 INSERT INTO marketplace_attempts(order_id,started,state,observed_ref)
 VALUES(NEW.id,NEW.checkout_started_at,CASE WHEN NEW.provider_ref IS NULL THEN 'ready' ELSE 'linked' END,NEW.provider_ref);
END;
-- statement
CREATE TRIGGER pilot_event AFTER UPDATE OF state ON marketplace_attempts
BEGIN
 INSERT INTO marketplace_attempt_events(order_id,outcome,evidence) VALUES(NEW.order_id,NEW.state,NEW.observed_ref);
END;
-- statement
CREATE TRIGGER pilot_link BEFORE UPDATE OF provider_ref ON marketplace_orders
WHEN NEW.review_ref_hash IS NOT NULL AND (OLD.provider_ref IS NOT NULL AND OLD.provider_ref IS NOT NEW.provider_ref
 OR NOT EXISTS(SELECT 1 FROM marketplace_attempts WHERE order_id=NEW.id AND state IN ('linked','observed') AND observed_ref=NEW.provider_ref))
BEGIN SELECT RAISE(ABORT,'Unverified checkout link'); END;
-- statement
CREATE TRIGGER pilot_linked AFTER UPDATE OF provider_ref ON marketplace_orders
WHEN NEW.review_ref_hash IS NOT NULL
BEGIN UPDATE marketplace_attempts SET state='linked' WHERE order_id=NEW.id; END;
-- statement
CREATE TRIGGER pilot_payment_guard BEFORE UPDATE OF status ON marketplace_orders
WHEN OLD.status='pending' AND NEW.status<>'pending' AND NEW.review_ref_hash IS NOT NULL
 AND (coalesce(OLD.checkout_claim_until,0)>unixepoch('subsec')*1000
 OR NOT EXISTS(SELECT 1 FROM marketplace_attempts WHERE order_id=NEW.id AND state='linked' AND observed_ref=NEW.provider_ref))
BEGIN SELECT RAISE(IGNORE); END;
