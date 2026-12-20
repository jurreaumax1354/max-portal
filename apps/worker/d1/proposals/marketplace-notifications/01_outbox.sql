-- Local proposal. Run only against an isolated notification store.
CREATE TABLE notification_outbox (
  id TEXT PRIMARY KEY NOT NULL,
  order_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('order-confirmed','refund-confirmed')),
  state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','sending','retry','sent','held')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
  due_ms INTEGER NOT NULL,
  lease TEXT,
  receipt TEXT,
  reason TEXT
);
CREATE INDEX notification_due ON notification_outbox(state,due_ms,id);
CREATE TABLE notification_history (
  seq INTEGER PRIMARY KEY,
  id TEXT NOT NULL REFERENCES notification_outbox(id),
  state TEXT NOT NULL,
  attempts INTEGER NOT NULL,
  at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reason TEXT,
  receipt TEXT
);
CREATE TRIGGER notification_queued AFTER INSERT ON notification_outbox
BEGIN
  INSERT INTO notification_history(id,state,attempts) VALUES(NEW.id,NEW.state,NEW.attempts);
END;
CREATE TRIGGER notification_changed AFTER UPDATE ON notification_outbox
BEGIN
  INSERT INTO notification_history(id,state,attempts,reason,receipt)
  VALUES(NEW.id,NEW.state,NEW.attempts,NEW.reason,NEW.receipt);
END;
