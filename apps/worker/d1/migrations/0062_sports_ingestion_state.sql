-- One lease per league fences concurrent and repeated scheduled deliveries.
CREATE TABLE sports_ingestion_state (
  league TEXT PRIMARY KEY CHECK(league IN ('NFL', 'NBA')),
  scheduled_at INTEGER NOT NULL,
  lease_owner TEXT,
  lease_expires_at TEXT,
  last_attempt_at TEXT NOT NULL,
  last_success_at TEXT,
  last_status TEXT NOT NULL CHECK(last_status IN ('running', 'success', 'failed')),
  last_error TEXT,
  CHECK((lease_owner IS NULL) = (lease_expires_at IS NULL))
);

-- This row is inserted and deleted in the same batch as the catalog write.
-- Its CHECK aborts the whole transaction when the worker no longer owns a lease.
CREATE TABLE sports_ingestion_fence (
  owner TEXT PRIMARY KEY,
  allowed INTEGER NOT NULL CHECK(allowed = 1)
);
