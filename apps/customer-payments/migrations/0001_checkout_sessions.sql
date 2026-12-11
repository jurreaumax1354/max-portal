CREATE TABLE checkout_sessions (
  order_id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount > 0),
  currency TEXT NOT NULL,
  title TEXT NOT NULL,
  return_url TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  session_id TEXT UNIQUE,
  session_url TEXT
);
