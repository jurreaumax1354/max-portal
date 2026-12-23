ALTER TABLE checkout_sessions ADD COLUMN adapter TEXT NOT NULL DEFAULT 'stripe_checkout' CHECK(adapter IN ('stripe_checkout','stripe','paypal','square','braintree'));
CREATE TRIGGER immutable_adapter BEFORE UPDATE OF adapter ON checkout_sessions BEGIN SELECT RAISE(ABORT,'Immutable adapter'); END;
-- Private test payments database only. Never store tender tokens or webhook payloads.
CREATE TABLE sandbox_actions (
 order_id TEXT NOT NULL REFERENCES checkout_sessions(order_id),
 provider TEXT NOT NULL CHECK(provider IN ('stripe','paypal','square','braintree')),
 action TEXT NOT NULL, reference TEXT NOT NULL, outcome TEXT,
 created INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(order_id,action)
);
CREATE TABLE sandbox_notifications (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 provider TEXT NOT NULL, event_id TEXT NOT NULL, order_id TEXT NOT NULL REFERENCES checkout_sessions(order_id),
 reference TEXT NOT NULL, received INTEGER NOT NULL DEFAULT (unixepoch()),
 UNIQUE(provider,event_id)
);

CREATE TRIGGER prevent_dual_checkout BEFORE UPDATE OF session_id ON checkout_sessions
WHEN NEW.session_id IS NOT NULL AND EXISTS(SELECT 1 FROM sandbox_actions WHERE order_id=NEW.order_id)
BEGIN SELECT RAISE(ABORT,'Adapter already selected'); END;
CREATE TRIGGER prevent_double_dispatch BEFORE INSERT ON sandbox_actions
WHEN EXISTS(SELECT 1 FROM checkout_sessions WHERE order_id=NEW.order_id AND session_id IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'Checkout already selected'); END;

CREATE UNIQUE INDEX sandbox_transaction ON sandbox_actions(provider,reference) WHERE action='create' AND outcome IS NOT NULL;

CREATE TABLE sandbox_events (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES checkout_sessions(order_id),
 provider TEXT NOT NULL, reference TEXT NOT NULL, kind TEXT NOT NULL, recorded TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 environment TEXT NOT NULL DEFAULT 'sandbox' CHECK(environment='sandbox'), UNIQUE(order_id,kind)
);
CREATE TRIGGER refund_requested AFTER INSERT ON sandbox_actions WHEN NEW.action='refund'
BEGIN INSERT INTO sandbox_events(order_id,provider,reference,kind) VALUES(NEW.order_id,NEW.provider,NEW.reference,'refund_initiated'); END;
CREATE TRIGGER payment_observed AFTER UPDATE OF outcome ON sandbox_actions WHEN NEW.outcome IN ('authorized','paid','failed','refunded')
BEGIN INSERT INTO sandbox_events(order_id,provider,reference,kind)
 VALUES(NEW.order_id,NEW.provider,NEW.reference,CASE NEW.outcome WHEN 'authorized' THEN 'payment_authorized' WHEN 'paid' THEN 'payment_captured' WHEN 'failed' THEN 'payment_failed' ELSE 'refund_completed' END); END;
