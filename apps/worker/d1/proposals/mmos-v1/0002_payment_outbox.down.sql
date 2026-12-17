CREATE TABLE IF NOT EXISTS _mmos_guard (n INTEGER CHECK(n=0));
INSERT INTO _mmos_guard SELECT (SELECT COUNT(*) FROM mmos_payment_dispatch)+(SELECT COUNT(*) FROM mmos_payment_outbox);
DROP TABLE mmos_payment_dispatch;
DROP TABLE mmos_payment_outbox;
DROP TABLE _mmos_guard;
