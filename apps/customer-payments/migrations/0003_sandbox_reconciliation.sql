-- Private sandbox ledger only. No provider claims are settlement proof.
ALTER TABLE sandbox_notifications ADD COLUMN processing TEXT NOT NULL DEFAULT 'pending' CHECK(processing IN ('pending','observed','exception'));
CREATE INDEX sandbox_by_order ON sandbox_notifications(order_id,processing);
CREATE TRIGGER sandbox_event_no_edit BEFORE UPDATE ON sandbox_events BEGIN SELECT RAISE(ABORT,'Immutable event'); END;
CREATE TRIGGER sandbox_event_no_delete BEFORE DELETE ON sandbox_events BEGIN SELECT RAISE(ABORT,'Immutable event'); END;
CREATE TRIGGER sandbox_stripe_session AFTER UPDATE OF session_id ON checkout_sessions
WHEN NEW.adapter='stripe_checkout' AND OLD.session_id IS NULL AND NEW.session_id IS NOT NULL
BEGIN INSERT INTO sandbox_events(order_id,provider,reference,kind) VALUES(NEW.order_id,'stripe',NEW.session_id,'payment_session_created'); END;
CREATE TRIGGER sandbox_native_session AFTER INSERT ON checkout_sessions
WHEN NEW.adapter IN ('stripe','square','paypal','braintree')
BEGIN INSERT INTO sandbox_events(order_id,provider,reference,kind) VALUES(NEW.order_id,NEW.adapter,'sandbox_'||NEW.adapter||'_'||NEW.order_id,'payment_session_created'); END;
CREATE TRIGGER sandbox_buyer AFTER INSERT ON sandbox_events WHEN NEW.kind='payment_authorized'
BEGIN INSERT OR IGNORE INTO sandbox_events(order_id,provider,reference,kind) VALUES(NEW.order_id,NEW.provider,NEW.reference,'buyer_authorization_completed'); END;
CREATE TRIGGER sandbox_cancel AFTER UPDATE OF outcome ON sandbox_actions WHEN NEW.action='cancel' AND NEW.outcome='failed'
BEGIN INSERT OR IGNORE INTO sandbox_events(order_id,provider,reference,kind) VALUES(NEW.order_id,NEW.provider,NEW.reference,'payment_cancelled'); END;
