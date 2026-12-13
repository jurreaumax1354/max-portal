import { sha256 } from "../src/access";
import { env, reset, applyD1Migrations } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { it, expect, beforeEach } from "vitest";
import type { Env } from "../src/types";
import { reconcileSports } from "../src/sports-reconciliation";
import { mixed } from "./sports-reconciliation.fixture";
import { command, proposal, expand } from "./sports-scan.fixture";
import {
  advanceScan,
  checkpoint,
  installScanFixture,
  pauseScan,
  publishedPage,
  startScan,
} from "../src/sports-scan";
const local = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] },
  db = local.DB;
type Run = Awaited<ReturnType<typeof startScan>>;
const step = (s: Run) => advanceScan(db, s.id, s.checksum);
async function finish(s: Run) {
  while (!["completed", "failed", "published"].includes(s.status))
    s = await step(s);
  return s;
}
const count = () =>
  db.prepare("SELECT COUNT(*) AS n FROM scan_publications").first("n");
beforeEach(async () => {
  await reset();
  await applyD1Migrations(db, local.TEST_MIGRATIONS);
  await installScanFixture(db);
});
it("matches canonical WP006 in key order across uneven pages, retries, staged and published boundaries", async () => {
  await mixed(local);
  const control = await reconcileSports(db);
  const pending = await startScan(db, 4);
  await expect(publishedPage(db, pending.id, 1)).rejects.toThrow();
  const [first, duplicate] = await Promise.all([step(pending), step(pending)]);
  expect(first.pages).toBe(1);
  expect(duplicate.pages).toBe(1);
  expect(await step(pending)).toEqual(first);
  const paused = await pauseScan(db, first.id);
  expect(paused.status).toBe("interrupted");
  expect(paused.cursor).toBe(first.cursor);
  const done = await finish(paused);
  expect(done.status).toBe("completed");
  expect(await count()).toBe(0);
  await expect(publishedPage(db, done.id, 1)).rejects.toThrow();
  const published = await step(done);
  expect(published.digest).toBe(control.digest);
  expect(published.counts).toEqual(control.counts);
  expect(published.counts.blocked).toBe(7);
  const records = [];
  for (let i = 1; i <= published.pages; i++)
    records.push(...(await publishedPage(db, done.id, i)).records);
  expect(records).toEqual(control.records);
  expect(await step(done)).toEqual(published);
  expect(await step(published)).toEqual(published);
  expect(await count()).toBe(1);
  await expand(local, 0);
  expect((await publishedPage(db, done.id, 1)).digest).toBe(control.digest);
});
it("handles empty input and rejects invalid size, missing checkpoint and incompatible tokens", async () => {
  for (const n of [0, -1, 1.2, 17])
    await expect(startScan(db, n)).rejects.toThrow(/size/);
  const a = await startScan(db, 1),
    b = await startScan(db, 1);
  await expect(advanceScan(db, a.id, b.checksum)).rejects.toThrow(/Stale/);
  const empty = await step(await finish(a));
  expect(empty.digest).toBe((await reconcileSports(db)).digest);
  expect((await publishedPage(db, a.id, 1)).records).toEqual([]);
  await db
    .prepare(
      "UPDATE scan_runs SET body=json_set(body,'$.cursor','wrong') WHERE id=?",
    )
    .bind(b.id)
    .run();
  await expect(checkpoint(db, b.id)).rejects.toThrow(/damaged/);
  await db.prepare("DELETE FROM scan_runs WHERE id=?").bind(b.id).run();
  await expect(checkpoint(db, b.id)).rejects.toThrow(/Missing/);
});
it("rolls back first and later page, publication and lost acknowledgement without duplicate acceptance", async () => {
  await mixed(local);
  let s = await startScan(db, 3);
  for (const target of [0, 1, 3]) {
    while (s.pages < target) s = await step(s);
    if (target === 3) expect(s.stage).toBe(1);
    await db
      .prepare(
        `CREATE TRIGGER stop_step BEFORE UPDATE ON scan_runs BEGIN SELECT RAISE(ABORT,'fixture interruption'); END`,
      )
      .run();
    await expect(step(s)).rejects.toThrow(/fixture interruption/);
    expect(await checkpoint(db, s.id)).toEqual(s);
    expect(await count()).toBe(0);
    expect(
      await db.prepare("SELECT COUNT(*) AS n FROM scan_pages").first("n"),
    ).toBe(target);
    await db.prepare("DROP TRIGGER stop_step").run();
    s = await step(s);
  }
});
it("fences publication within the transaction and recovers a lost response", async () => {
  await mixed(local);
  const done = await finish(await startScan(db, 8));
  await db
    .prepare(
      `CREATE TRIGGER last_change AFTER INSERT ON scan_publications BEGIN UPDATE sports_games SET season=season+1; END`,
    )
    .run();
  await expect(step(done)).rejects.toThrow(/boundary changed/);
  expect(await count()).toBe(0);
  expect(await checkpoint(db, done.id)).toEqual(done);
  await db.prepare("DROP TRIGGER last_change").run();
  await Promise.all([step(done), step(done)]); // discard both acknowledgements
  const published = await checkpoint(db, done.id);
  expect(published.status).toBe("published");
  expect(await step(done)).toEqual(published);
  expect(await step(published)).toEqual(published);
  expect(await count()).toBe(1);
  await expect(
    db
      .prepare("INSERT INTO scan_publications SELECT * FROM scan_publications")
      .run(),
  ).rejects.toThrow(/UNIQUE/);
});
it("invalidates on prediction insertion, committed update, deletion and damaged evidence; never rebases a run", async () => {
  await mixed(local);
  const start = async () => step(await startScan(db, 4));
  const stale = async (s: Run) => {
    const next = await step(s);
    expect(next).toMatchObject({
      boundary: s.boundary,
      status: "failed",
      reason: "source changed",
    });
    expect(await count()).toBe(0);
  };
  let s = await start();
  await expand(local, 0);
  await stale(s);
  s = await finish(await startScan(db, 4));
  await db
    .prepare("UPDATE sports_games SET season=season+1 WHERE id='fixture'")
    .run();
  await stale(s);
  s = await start();
  await db
    .prepare("DELETE FROM bemax_command_events WHERE event_type='proposed'")
    .run();
  await stale(s);
  s = await start();
  await db.prepare("DROP TRIGGER sports_pregame_no_update").run();
  await db
    .prepare(
      "UPDATE sports_pregame_assessments SET snapshot_hash=lower(hex(zeroblob(32))) WHERE id='run'",
    )
    .run();
  await stale(s);
  const next = await step(await finish(await startScan(db, 5)));
  expect(next.counts.complete).toBe(1); // sample-0 survives corruption of run
  const control = await reconcileSports(db);
  expect(control.records.find((r) => r.assessmentId === "run")?.status).toBe(
    "FINGERPRINT_MISMATCH",
  );
  expect(next.digest).toBe(control.digest);
  expect(next.counts.blocked).toBe(8);
});
it("keeps competing successors, Governor checks, original grades and retry semantics intact mid-scan", async () => {
  await mixed(local);
  const a = await proposal(local, "research", "r3", "r4"),
    b = await proposal(local, "research", "r3", "other");
  const s = await step(await startScan(db, 2));
  const execute = (proposalId: string) =>
    command(local, { proposalId, confirmation: true });
  const original = (
    await db.prepare("SELECT * FROM sports_grade_revisions ORDER BY 1,2").all()
  ).results;
  expect(
    (
      await command(
        local,
        { proposalId: a, confirmation: true },
        "synthetic-operator-token",
      )
    ).status,
  ).toBe(403);
  expect((await command(local, { proposalId: a })).status).toBe(400);
  const results = await Promise.all([execute(a), execute(b)]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  const winner = results[0].ok ? a : b;
  expect(await (await execute(winner)).json()).toMatchObject({
    replayed: true,
  });
  expect((await step(s)).status).toBe("failed");
  expect(await count()).toBe(0);
  const after = (
    await db.prepare("SELECT * FROM sports_grade_revisions ORDER BY 1,2").all()
  ).results;
  expect(after).toHaveLength(original.length + 7);
  expect(after).toEqual(expect.arrayContaining(original));
  const fresh = await step(await finish(await startScan(db, 4)));
  expect(fresh.digest).toBe((await reconcileSports(db)).digest);
});
it("rejects damaged staged records and incompatible algorithms before publication", async () => {
  await mixed(local);
  const s = await finish(await startScan(db, 2));
  await db.prepare("DROP TRIGGER scan_pages_UPDATE").run();
  await db.prepare("UPDATE scan_pages SET records='[]' WHERE n=1").run();
  await expect(step(s)).rejects.toThrow(/Damaged page chain/);
  expect(await count()).toBe(0);
  const { checksum, ...old } = await startScan(db, 2);
  const body = JSON.stringify({ ...old, algorithm: "obsolete" });
  await db
    .prepare("UPDATE scan_runs SET body=?,checksum=? WHERE id=?")
    .bind(body, await sha256(body), old.id)
    .run();
  await expect(checkpoint(db, old.id)).rejects.toThrow(/Incompatible/);
});
it("permits Governor retrieval only after publication and never exposes incomplete pages", async () => {
  await mixed(local);
  const s = await startScan(db, 4);
  const request = { command: `show sports reconciliation ${s.id} page 1` };
  expect((await command(local, request)).status).toBe(409);
  expect(
    (await command(local, request, "synthetic-operator-token")).status,
  ).toBe(403);
  const accepted = await step(await finish(s));
  expect(await (await command(local, request)).json()).toEqual(
    await publishedPage(db, accepted.id, 1),
  );
});
it("fails closed instead of truncating an oversized governance history", async () => {
  await mixed(local);
  await db
    .prepare(
      `WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<257)
    INSERT INTO bemax_command_events
    SELECT 'synthetic-read-'||i,(SELECT id FROM bemax_command_proposals ORDER BY id LIMIT 1),
      'synthetic-reader','fixture','read','{}','2099-01-01T00:00:00Z' FROM n`,
    )
    .run();
  const failed = await finish(await startScan(db, 16));
  expect(failed).toMatchObject({
    status: "failed",
    reason: "Dependency limit exceeded",
  });
  expect(await count()).toBe(0);
  await expect(publishedPage(db, failed.id, 1)).rejects.toThrow();
});
