/** Opt-in disposable D1 drills only. No route, scheduler or time-based expiry. */
import { advanceScan, checkpoint, startScan } from "./sports-scan.js";

import { byteLimits, measureJson } from "./sports-bytes.js";
import { canonical } from "./sports-pregame.js";

type Run = Awaited<ReturnType<typeof checkpoint>>;
export const attemptLimit = 3;

// Supply the same group key on every recovery. Unkeyed WP008 calls are independent.
// One original and two fresh boundaries per job. Never retry unknown failures,
// publication acknowledgement loss, integrity failures or oversized histories.
export async function scanWithRetry(
  db: D1Database,
  size: number,
  beforeStep?: (state: Readonly<Run>, attempt: number) => Promise<void>,
  group?: string,
) {
  if (group !== undefined && !/^[a-zA-Z0-9_-]{1,80}$/.test(group))
    throw Error("Invalid retry group");
  const attempts: Run[] = [];
  for (let attempt = 1; attempt <= attemptLimit; attempt++) {
    let run = await startScan(
      db,
      size,
      group ? { group, ordinal: attempt } : undefined,
    );
    while (run.status !== "published" && run.status !== "failed") {
      await beforeStep?.(run, attempt);
      try {
        run = await advanceScan(db, run.id, run.checksum);
      } catch (error) {
        if (
          !group ||
          !(error instanceof Error) ||
          error.message !== "Stale continuation"
        )
          throw error;
        run = await checkpoint(db, run.id);
      }
    }
    attempts.push(run);
    if (run.status === "published")
      return { status: "published", attempts } as const;
    if (run.reason !== "source changed")
      return { status: "failed", attempts } as const;
  }
  // Preserve the ordered set of invalidated boundaries across cold restores.
  const evidence = attempts.map(({ id, boundary, checksum }) => ({
    id,
    boundary,
    checksum,
    ...(group ? { reason: "source changed" } : {}),
  }));
  measureJson("abandonment", evidence);
  const serialized = canonical(evidence);
  await db
    .prepare(
      "INSERT INTO scan_abandoned(first_run, attempts) VALUES (?,?) ON CONFLICT(first_run) DO NOTHING",
    )
    .bind(attempts[0].id, serialized)
    .run();
  const saved = await db
    .prepare(
      `SELECT attempts FROM scan_abandoned WHERE first_run=? AND length(cast(attempts AS blob))<=${byteLimits.abandonment}`,
    )
    .bind(attempts[0].id)
    .first("attempts");
  if (saved !== serialized) throw Error("Abandonment evidence mismatch");
  return { status: "abandoned", attempts } as const;
}

// A terminal generation conflict is permanently non-resumable in WP007. Only its
// empty checkpoint can be compacted. Keep a durable audit stub, even on replay.
export const retentionSchema = [
  `CREATE TABLE scan_attempts(job TEXT NOT NULL, ordinal INTEGER NOT NULL CHECK(ordinal BETWEEN 1 AND 3),
    run TEXT UNIQUE NOT NULL REFERENCES scan_runs(id), PRIMARY KEY(job,ordinal))`,
  `CREATE TABLE scan_abandoned(first_run TEXT PRIMARY KEY NOT NULL, attempts TEXT NOT NULL)`,
  `CREATE TABLE scan_retired(run TEXT PRIMARY KEY NOT NULL, boundary INTEGER NOT NULL,
    algorithm TEXT NOT NULL, checksum TEXT NOT NULL, reason TEXT NOT NULL)`,
  ...["scan_retired", "scan_abandoned", "scan_attempts"].flatMap((table) =>
    ["UPDATE", "DELETE"].map(
      (op) => `CREATE TRIGGER ${table}_${op} BEFORE ${op} ON ${table}
    BEGIN SELECT RAISE(ABORT,'Immutable retirement'); END`,
    ),
  ),
  `CREATE TRIGGER scan_protect BEFORE DELETE ON scan_runs WHEN
    NOT EXISTS (SELECT 1 FROM scan_retired WHERE run=OLD.id AND checksum=OLD.checksum)
    OR json_extract(OLD.body,'$.status') IS NOT 'failed'
    OR json_extract(OLD.body,'$.reason') IS NOT 'source changed'
    OR json_extract(OLD.body,'$.pages') IS NOT 0
    OR EXISTS(SELECT 1 FROM scan_pages WHERE run=OLD.id)
    OR EXISTS(SELECT 1 FROM scan_publications WHERE run=OLD.id)
    BEGIN SELECT RAISE(ABORT,'Protected checkpoint'); END`,
];
export async function retireEmptyFailure(
  db: D1Database,
  id: string,
  expected: string,
) {
  const prior = await db
    .prepare("SELECT checksum FROM scan_retired WHERE run=?")
    .bind(id)
    .first<string>("checksum");
  if (prior !== null) {
    if (prior !== expected) throw Error("Retirement token mismatch");
    return false;
  }
  const run = await checkpoint(db, id);
  if (
    run.checksum !== expected ||
    run.status !== "failed" ||
    run.reason !== "source changed" ||
    run.pages !== 0
  )
    throw Error("Protected checkpoint");
  const [, removed] = await db.batch([
    db
      .prepare(
        `INSERT INTO scan_retired SELECT id,?,?,checksum,? FROM scan_runs WHERE id=? AND checksum=?`,
      )
      .bind(run.boundary, run.algorithm, run.reason, id, expected),
    db
      .prepare("DELETE FROM scan_runs WHERE id=? AND checksum=?")
      .bind(id, expected),
  ]);
  return removed.meta.changes === 1;
}
