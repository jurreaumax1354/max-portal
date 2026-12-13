// Cold copy at a barrier between synthetic writes, never a hot filesystem copy.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { backup, restore, digest } from "./sports-local-backup.mjs";

test("cold barriers during churn and after retirement preserve failed, paused, scanned and published runs", async () => {
  const migrations = (
    await readD1Migrations("./apps/worker/d1/migrations")
  ).filter((m) => /^(004[2-7]|005[34])_/.test(m.name));
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
 import {mixed} from './apps/worker/test/sports-reconciliation.fixture.ts';
 import {churn,exhaust} from './apps/worker/test/sports-budget.fixture.ts';
 import {installScanFixture,scanSchema,advanceScan,startScan,checkpoint,pauseScan,publishedPage} from './apps/worker/src/sports-scan.ts';
 import {retentionSchema,retireEmptyFailure,scanWithRetry} from './apps/worker/src/sports-scan-policy.ts';
 let instance;
 export default {async fetch(request,env){
  instance??=crypto.randomUUID();const db=env.DB, {op,r}=await request.json();
  const step=s=>advanceScan(db,s.id,s.checksum);
  if(op==='seed'){
   await installScanFixture(db);await db.batch(retentionSchema.map(q=>db.prepare(q)));await mixed(env);
   const stale=await step(await startScan(db,4));const abandoned=await exhaust(db);
   return Response.json({instance,stale,abandoned,schema:[...scanSchema,...retentionSchema]});
  }
  if(op==='stabilize'){
   await churn(db); const failed=await step(r);
   const pending=await startScan(db,3), active=await step(await startScan(db,3));
   const paused=await pauseScan(db,(await step(await startScan(db,3))).id);
   const complete=async()=>{let s=await startScan(db,4);while(s.status!=='completed'){if(s.status==='failed')throw Error(s.reason);s=await step(s)}return s};
   const done=await complete(), token=await complete(), published=await step(token);
   return Response.json({failed,pending,active,paused,done,token,published});
  }
  if(op==='retry'){
    try{return Response.json(await scanWithRetry(db,4,async(s,n)=>{if(n<=r.conflicts)await churn(db)},r.key))}
    catch(e){if(!e.message.includes('synthetic stop'))throw e;return Response.json({stopped:true})}
  }
  if(op==='retire')return Response.json(await retireEmptyFailure(db,r.id,r.checksum));
  if(op==='read')return Response.json(await publishedPage(db,r.id,1));
  if(op==='step')return Response.json(await step(r));
  if(op==='state')return Response.json(await checkpoint(db,r.id));
  return Response.json(instance);
 }} `,
    },
    write: false,
    bundle: true,
    platform: "neutral",
    format: "esm",
    mainFields: ["module", "main"],
    conditions: ["worker", "browser"],
    external: ["cloudflare:*", "node:*"],
  });
  const root = await mkdtemp(join(tmpdir(), "wp008-"));
  let directory = join(root, "source");
  const open = (path) =>
    new Miniflare(
      convertV4MiniflareOptions({
        resourcePersistencePath: path,
        cf: false,
        workers: [
          {
            name: "retention",
            modules: true,
            script: bundle.outputFiles[0].text,
            compatibilityDate: "2026-01-01",
            compatibilityFlags: ["nodejs_compat"],
            d1Databases: { DB: "private-fixture" },
            bindings: { GOVERNOR_API_TOKEN: "synthetic-test-token" },
          },
        ],
      }),
    );
  let worker = open(directory);
  async function call(op, r) {
    const response = await worker.dispatchFetch("https://portal.test/", {
      method: "POST",
      body: JSON.stringify({ op, r }),
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  async function inventory() {
    const db = await worker.getD1Database("DB");
    const schema = (
      await db
        .prepare(
          `SELECT name,type,sql FROM sqlite_master WHERE name GLOB 'scan_*' OR name GLOB 'sports_*' OR name GLOB 'bemax_command_*' ORDER BY name`,
        )
        .all()
    ).results;
    const hashes = {};
    for (const { name, type } of schema) {
      if (type !== "table") continue;
      assert.match(name, /^[a-z_0-9]+$/);
      const rows = (
        await db.prepare(`SELECT * FROM ${name} ORDER BY 1,2`).all()
      ).results;
      hashes[name] = [rows.length, digest(rows)];
    }
    assert.deepEqual(
      (await db.prepare("PRAGMA foreign_key_check").all()).results,
      [],
    );
    return { schema: digest(schema), hashes };
  }
  async function cycle(schema) {
    const expected = await inventory(),
      prior = await call("instance");
    await worker.dispose();
    const archive = await backup(root, directory, schema, expected);
    directory = await restore(root, archive, schema, async (candidate) => {
      worker = open(candidate);
      try {
        assert.notEqual(await call("instance"), prior);
        return await inventory();
      } finally {
        await worker.dispose();
      }
    });
    worker = open(directory);
    assert.deepEqual(await inventory(), expected);
    console.log(
      "COLD",
      archive.checksum,
      JSON.stringify(
        Object.fromEntries(
          Object.entries(expected.hashes)
            .filter(([k]) => k.startsWith("scan_"))
            .map(([k, v]) => [k, v[0]]),
        ),
      ),
    );
  }
  try {
    const db = await worker.getD1Database("DB");
    for (const m of migrations)
      await db.batch(m.queries.map((q) => db.prepare(q)));
    const { stale, abandoned, schema } = await call("seed");
    assert.equal(abandoned.status, "abandoned");
    const recipe = [...migrations, ...schema];
    await cycle(recipe);
    for (const r of abandoned.attempts)
      assert.deepEqual(await call("step", r), r);
    const { failed, pending, active, paused, done, token, published } =
      await call("stabilize", stale);
    assert.equal(failed.reason, "source changed");
    assert.equal(published.counts.blocked, 7);
    const before = await inventory(),
      page = await call("read", published),
      empty = abandoned.attempts[0];
    assert.equal(await call("retire", empty), true);
    const after = await inventory();
    for (const [name, value] of Object.entries(before.hashes))
      if (!["scan_runs", "scan_retired"].includes(name))
        assert.deepEqual(after.hashes[name], value);
    await cycle(recipe);
    const restored = await worker.getD1Database("DB");
    const evidence = await restored
      .prepare("SELECT attempts FROM scan_abandoned WHERE first_run=?")
      .bind(empty.id)
      .first("attempts");
    assert.deepEqual(
      JSON.parse(evidence),
      abandoned.attempts.map(({ id, boundary, checksum }) => ({
        id,
        boundary,
        checksum,
      })),
    );
    assert.equal(await call("retire", empty), false);
    for (const r of [
      failed,
      pending,
      active,
      paused,
      done,
      published,
      ...abandoned.attempts.slice(1),
    ])
      assert.deepEqual(await call("state", r), r);
    assert.deepEqual(await call("step", token), published);
    assert.deepEqual(await call("read", published), page);
    const accepted = await call("step", done);
    assert.equal(accepted.digest, published.digest);
    assert.deepEqual(await call("step", done), accepted);
    let resumed = paused;
    for (let i = 0; i < 10 && resumed.status !== "published"; i++)
      resumed = await call("step", resumed);
    assert.equal(resumed.digest, published.digest);
    assert.equal(resumed.boundary, paused.boundary);
    assert.equal((await inventory()).hashes.scan_publications[0], 3);
    // WP009: use the same database so protected WP008 receipts survive all faults.
    const sql = async (query) =>
      (await worker.getD1Database("DB")).prepare(query).run();
    const attempts = async (key) =>
      (
        await (
          await worker.getD1Database("DB")
        )
          .prepare(
            `SELECT a.ordinal,a.run,r.checksum FROM scan_attempts a JOIN scan_runs r ON a.run=r.id WHERE job=? ORDER BY ordinal`,
          )
          .bind(key)
          .all()
      ).results;
    const retry = (key, conflicts = 0) => call("retry", { key, conflicts });
    await sql(
      `INSERT INTO bemax_command_events SELECT 'too-large',proposal_id,actor_id,tool_id,'read',hex(zeroblob(262145)),created_at FROM bemax_command_events WHERE proposal_id IS NOT NULL LIMIT 1`,
    );
    const rejected = await retry("oversize");
    assert.equal(
      rejected.attempts[0].reason,
      "dependencies byte limit exceeded",
    );
    await sql(`DELETE FROM bemax_command_events WHERE id='too-large'`);
    await sql(
      `CREATE TRIGGER stop_next BEFORE INSERT ON scan_attempts WHEN NEW.ordinal=2 BEGIN SELECT RAISE(ABORT,'synthetic stop'); END`,
    );
    for (const key of ["recover", "exhaust"])
      assert.deepEqual(await retry(key, 3), { stopped: true });
    await sql("DROP TRIGGER stop_next");
    const first = await attempts("exhaust");
    assert.equal(first.length, 1);
    await cycle(recipe);
    assert.deepEqual(await retry("oversize"), rejected);
    const success = await retry("recover");
    assert.equal(success.status, "published");
    assert.equal(success.attempts.length, 2);
    for (const when of ["BEFORE", "AFTER"]) {
      await sql(
        `CREATE TRIGGER stop_summary ${when} INSERT ON scan_abandoned BEGIN SELECT RAISE(ABORT,'synthetic stop'); END`,
      );
      assert.deepEqual(await retry("exhaust", 3), { stopped: true });
      await sql("DROP TRIGGER stop_summary");
      assert.equal((await attempts("exhaust")).length, 3);
      assert.equal((await inventory()).hashes.scan_abandoned[0], 1);
      await cycle(recipe);
    }
    const exhausted = await attempts("exhaust");
    assert.deepEqual(exhausted[0], first[0]);
    const [one, two] = await Promise.all([retry("exhaust"), retry("exhaust")]);
    assert.deepEqual(one, two);
    assert.equal(one.status, "abandoned");
    assert.deepEqual(
      one.attempts.map((a) => a.id),
      exhausted.map((a) => a.run),
    );
    assert.ok(
      one.attempts.every(
        (a) => a.reason === "source changed" && a.status === "failed",
      ),
    );
    await cycle(recipe);
    assert.deepEqual(await retry("exhaust"), one);
    assert.deepEqual(await retry("recover"), success);
    assert.deepEqual(await call("read", published), page);
    assert.deepEqual(await attempts("exhaust"), exhausted);
    const final = await inventory();
    assert.equal(final.hashes.scan_publications[0], 4);
    assert.equal(final.hashes.scan_abandoned[0], 2);
    assert.equal(final.hashes.scan_attempts[0], 6);
    assert.equal(final.hashes.scan_retired[0], 1);
  } finally {
    await worker.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
