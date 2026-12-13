import { advanceScan, checkpoint, startScan } from "../src/sports-scan";
import { scanWithRetry } from "../src/sports-scan-policy";

export type Run = Awaited<ReturnType<typeof checkpoint>>;
// All noise is synthetic, unrelated to the original command and correction history.
export async function churn(db: D1Database) {
  await db.batch([
    db.prepare(
      `INSERT INTO bemax_command_events VALUES ('noise',NULL,'synthetic','fixture','read','{}','2099-01-01T00:00:00Z')`,
    ),
    db.prepare(
      `UPDATE bemax_command_events SET details_json='{"synthetic":true}' WHERE id='noise'`,
    ),
    db.prepare(`DELETE FROM bemax_command_events WHERE id='noise'`),
  ]);
}
export async function exhaust(db: D1Database) {
  return scanWithRetry(db, 4, async (run, attempt) => {
    if (run.pages === attempt - 1) await churn(db);
  });
}
export async function measure(db: D1Database, size: number) {
  const started = Date.now();
  let state = await startScan(db, size);
  const pageMs: number[] = [];
  const bytes = (s: Run) => new TextEncoder().encode(JSON.stringify(s)).length;
  let maxCheckpoint = bytes(state),
    finalizeMs = 0;
  while (state.status !== "published" && state.status !== "failed") {
    const before = state,
      t = Date.now();
    state = await advanceScan(db, state.id, state.checksum);
    const elapsed = Date.now() - t;
    if (state.pages > before.pages) pageMs.push(elapsed);
    if (before.status === "completed") finalizeMs = elapsed;
    maxCheckpoint = Math.max(maxCheckpoint, bytes(state));
  }
  const ms = Date.now() - started;
  const payload = await db
    .prepare(
      `SELECT max(length(cast(records as blob))) peak,sum(length(cast(records as blob))) total FROM scan_pages WHERE run=?`,
    )
    .bind(state.id)
    .first();
  console.log(
    "BUDGET",
    JSON.stringify({
      size,
      ms,
      finalizeMs,
      maxCheckpoint,
      payload,
      pages: state.pages,
      roots: state.counts.total,
      status: state.status,
      reason: state.reason,
      peakMs: Math.max(...pageMs),
      sumMs: pageMs.reduce((a, b) => a + b, 0),
    }),
  );
  return state;
}
