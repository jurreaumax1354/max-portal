-- Separate payment adapter database only. Never apply to the Portal store.
CREATE TABLE mmos_payment_outbox (
  receipt TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL REFERENCES checkout_sessions(order_id),
  digest TEXT NOT NULL CHECK(length(digest)=64),
  snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
  recorded_at INTEGER NOT NULL,
  UNIQUE(order_id,digest)
);
CREATE TABLE mmos_payment_dispatch (
  attempt TEXT PRIMARY KEY NOT NULL,
  receipt TEXT NOT NULL REFERENCES mmos_payment_outbox(receipt),
  outcome TEXT NOT NULL CHECK(outcome IN ('unknown','failed','acknowledged')),
  recorded_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX mmos_ack ON mmos_payment_dispatch(receipt) WHERE outcome='acknowledged';
CREATE TRIGGER mmos_outbox_update BEFORE UPDATE ON mmos_payment_outbox BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER mmos_outbox_delete BEFORE DELETE ON mmos_payment_outbox BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER mmos_outbox_replace BEFORE INSERT ON mmos_payment_outbox WHEN EXISTS(SELECT 1 FROM mmos_payment_outbox WHERE receipt=NEW.receipt OR (order_id=NEW.order_id AND digest=NEW.digest)) BEGIN SELECT RAISE(ABORT,'duplicate'); END;
CREATE TRIGGER mmos_dispatch_update BEFORE UPDATE ON mmos_payment_dispatch BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER mmos_dispatch_delete BEFORE DELETE ON mmos_payment_dispatch BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER mmos_dispatch_replace BEFORE INSERT ON mmos_payment_dispatch WHEN EXISTS(SELECT 1 FROM mmos_payment_dispatch WHERE attempt=NEW.attempt OR (receipt=NEW.receipt AND outcome='acknowledged')) BEGIN SELECT RAISE(ABORT,'duplicate or acknowledged'); END;
