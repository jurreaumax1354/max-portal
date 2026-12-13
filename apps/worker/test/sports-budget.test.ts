import { env, reset, applyD1Migrations } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { it, expect, beforeEach } from "vitest";
import type { Env } from "../src/types";
import {
  checkpoint,
  installScanFixture,
  publishedPage,
  startScan,
  advanceScan,
  pauseScan,
} from "../src/sports-scan";
import {
  retentionSchema,
  retireEmptyFailure,
  scanWithRetry,
} from "../src/sports-scan-policy";
import { mixed } from "./sports-reconciliation.fixture";
import { churn, exhaust, measure, type Run } from "./sports-budget.fixture";
import { reconcileSports } from "../src/sports-reconciliation";
import { capturePregame } from "../src/sports-pregame";
import { abstain } from "./sports-pregame.fixture";
import { command, proposal } from "./sports-scan.fixture";
const local = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] },
  db = local.DB;
const step = (r: Run) => advanceScan(db, r.id, r.checksum);
const receipts = () =>
  db.prepare("SELECT count(*) n FROM scan_publications").first("n");
beforeEach(async () => {
  await reset();
  await applyD1Migrations(db, local.TEST_MIGRATIONS);
  await installScanFixture(db);
  await db.batch(retentionSchema.map((q) => db.prepare(q)));
  await mixed(local);
});
it("bounds concurrent scans under repeating insert/update/delete pressure, then recovers in order", async () => {
  const start = Date.now();
  const writer = async () => {
    for (let i = 0; i < 100; i++) await churn(db);
  };
  const [runs] = await Promise.all([
    Promise.all([exhaust(db), exhaust(db), exhaust(db)]),
    writer(),
  ]);
  const elapsed = Date.now() - start;
  for (const job of runs) {
    expect(job.status).toBe("abandoned");
    expect(job.attempts).toHaveLength(3);
    for (const r of job.attempts)
      expect(r).toMatchObject({ status: "failed", reason: "source changed" });
  }
  const ids = runs.flatMap((j) => j.attempts.map((a) => a.id));
  expect(new Set(ids).size).toBe(9);
  expect(await receipts()).toBe(0);
  const budget = await db
    .prepare(
      `SELECT (SELECT max(length(cast(body as blob))) FROM scan_runs) checkpointBytes,max(length(cast(records as blob))) pageBytes,count(*) pages FROM scan_pages`,
    )
    .first();
  console.log("PRESSURE", JSON.stringify({ elapsed, budget }));
  const recovered = await scanWithRetry(db, 4, async (s, n) => {
    if (n < 3 && s.status === "completed") await churn(db);
  });
  expect(recovered.status).toBe("published");
  expect(recovered.attempts).toHaveLength(3);
  expect(recovered.attempts[2].digest).toBe((await reconcileSports(db)).digest);
  expect(await receipts()).toBe(1);
});
it("keeps both active scans private during a confirmed successor race", async () => {
  const a = await proposal(local, "research", "r3", "one"),
    b = await proposal(local, "research", "r3", "two");
  const active = await Promise.all([
    step(await startScan(db, 1)),
    step(await startScan(db, 16)),
  ]);
  const responses = await Promise.all(
    [a, b].map((proposalId) =>
      command(local, { proposalId, confirmation: true }),
    ),
  );
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
  for (const r of active) expect((await step(r)).status).toBe("failed");
  expect(await receipts()).toBe(0);
  const fresh = await measure(db, 16);
  expect(fresh.digest).toBe((await reconcileSports(db)).digest);
  expect(fresh.counts.blocked).toBe(7);
});
it("checks the generation inside page and publication batches and preserves the prior cursor", async () => {
  for (const table of ["scan_pages", "scan_publications"]) {
    let r = await startScan(db, 4);
    if (table === "scan_publications")
      while (r.status !== "completed") r = await step(r);
    await db
      .prepare(
        `CREATE TRIGGER inject AFTER INSERT ON ${table} BEGIN UPDATE sports_games SET season=season+1; END`,
      )
      .run();
    await expect(step(r)).rejects.toThrow(/boundary changed/);
    expect(await checkpoint(db, r.id)).toEqual(r);
    expect(await receipts()).toBe(0);
    await db.prepare("DROP TRIGGER inject").run();
    await churn(db);
    expect((await step(r)).status).toBe("failed");
  }
});
it("protects every resumable state, staged evidence and receipts; atomically retires only empty invalidations", async () => {
  const failed = (await exhaust(db)).attempts;
  const pending = await startScan(db, 4),
    running = await step(await startScan(db, 4)),
    paused = await pauseScan(db, (await startScan(db, 1)).id);
  let done = await startScan(db, 16);
  while (done.status !== "completed") done = await step(done);
  const pub = await measure(db, 16);
  const page = await publishedPage(db, pub.id, 1);
  for (const r of [pending, running, paused, done, pub, ...failed.slice(1)]) {
    await expect(retireEmptyFailure(db, r.id, r.checksum)).rejects.toThrow(
      /Protected/,
    );
    await expect(
      db.prepare("DELETE FROM scan_runs WHERE id=?").bind(r.id).run(),
    ).rejects.toThrow(/Protected/);
    expect(await checkpoint(db, r.id)).toEqual(r);
  }
  const r = failed[0];
  await db
    .prepare(
      `CREATE TRIGGER stop BEFORE DELETE ON scan_runs BEGIN SELECT RAISE(ABORT,'interrupt'); END`,
    )
    .run();
  await expect(retireEmptyFailure(db, r.id, r.checksum)).rejects.toThrow(
    /interrupt/,
  );
  expect(await checkpoint(db, r.id)).toEqual(r);
  expect(await db.prepare("SELECT * FROM scan_retired").first()).toBeNull();
  await db.prepare("DROP TRIGGER stop").run();
  expect(await retireEmptyFailure(db, r.id, r.checksum)).toBe(true);
  expect(await retireEmptyFailure(db, r.id, r.checksum)).toBe(false);
  expect(await publishedPage(db, pub.id, 1)).toEqual(page);
  expect((await step(done)).digest).toBe(pub.digest);
});
it("accepts exactly 256 linked command events and refuses 257 without retry", async () => {
  await db
    .prepare(
      `WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<250)
 INSERT INTO bemax_command_events SELECT 'read-'||i,(SELECT id FROM bemax_command_proposals ORDER BY id LIMIT 1),'synthetic','fixture','read','{}','2099-01-01' FROM n`,
    )
    .run();
  expect(
    await db
      .prepare(
        "SELECT count(*) n FROM bemax_command_events WHERE proposal_id IS NOT NULL",
      )
      .first("n"),
  ).toBe(256);
  const good = await measure(db, 16);
  expect(good.digest).toBe((await reconcileSports(db)).digest);
  await db
    .prepare(
      `INSERT INTO bemax_command_events SELECT 'read-over',proposal_id,actor_id,tool_id,event_type,details_json,created_at FROM bemax_command_events WHERE id='read-1'`,
    )
    .run();
  const over = await scanWithRetry(db, 16);
  expect(over.status).toBe("failed");
  expect(over.attempts).toHaveLength(1);
  expect(over.attempts[0].reason).toBe("Dependency limit exceeded");
  expect(await receipts()).toBe(1);
});
it("publishes page 128, rejects page 129 and preserves all roots at size 16", async () => {
  await db
    .prepare(
      `INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season) VALUES('budget','league_nfl','h','a','2099-02-01T00:00:00.000Z',2099)`,
    )
    .run();
  const add = (i: number) =>
    capturePregame(local, {
      ...abstain,
      gameId: "budget",
      id: `budget-${i}`,
      observations: [],
    });
  for (let i = 0; i < 116; i++) await add(i);
  const exact = await measure(db, 1);
  expect(exact.pages).toBe(128);
  expect(exact.digest).toBe((await reconcileSports(db)).digest);
  const last = await publishedPage(db, exact.id, 128);
  expect(last.records).toHaveLength(1);
  await add(116);
  const over = await measure(db, 1);
  expect(over).toMatchObject({
    pages: 128,
    status: "failed",
    reason: "page budget exceeded",
  });
  expect(await receipts()).toBe(1);
  expect(await publishedPage(db, exact.id, 128)).toEqual(last);
  const wide = await measure(db, 16);
  expect(wide.counts.total).toBe(129);
  expect(wide.digest).toBe((await reconcileSports(db)).digest);
  expect((await publishedPage(db, wide.id, wide.pages)).records).toHaveLength(
    8,
  );
}, 60000);
it("preserves long confirmed chains at 254 joined grades and rejects 261", async () => {
  const correct = async (n: number) => {
    const preview = await command(local, {
      command: `correct sports result research r${n - 1} r${n} ${n % 2 ? "24-21" : "3-7"} fixture://wp008 Synthetic revision`,
    });
    expect(preview.status).toBe(201);
    const { proposalId } = await preview.json<{ proposalId: string }>();
    expect(
      (await command(local, { proposalId, confirmation: true })).status,
    ).toBe(200);
  };
  for (let i = 4; i <= 36; i++) await correct(i);
  const grades = () =>
    db.prepare("SELECT COUNT(*) n FROM sports_grade_revisions").first("n");
  expect(await grades()).toBe(254);
  const accepted = await measure(db, 16);
  expect(accepted.digest).toBe((await reconcileSports(db)).digest);
  expect(accepted.sampleSize).toBe(9);
  expect(accepted.counts.blocked).toBe(7);
  const original = await publishedPage(db, accepted.id, 1);
  expect(
    original.records.filter((r) => r.revisions.length === 36),
  ).toHaveLength(7);
  await correct(37);
  expect(await grades()).toBe(261);
  const refused = await measure(db, 16);
  expect(refused.reason).toBe("Dependency limit exceeded");
  expect(await receipts()).toBe(1);
  expect(await publishedPage(db, accepted.id, 1)).toEqual(original);
}, 60000);
