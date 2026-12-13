// Run with node --test. Each Miniflare owns a fresh workerd process; only its private D1 directory survives.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";

import { backup, restore, digest } from "./sports-local-backup.mjs";
import { readdir, writeFile, appendFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

test("synthetic scan scale, checkpoint restore and immutable publication", async () => {
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
    import {mixed} from './apps/worker/test/sports-reconciliation.fixture.ts';
    import {expand,exercise,command} from './apps/worker/test/sports-scan.fixture.ts';
    import {reconcileSports} from './apps/worker/src/sports-reconciliation.ts';
    import {scanSchema,installScanFixture,startScan,advanceScan,checkpoint,pauseScan,publishedPage} from './apps/worker/src/sports-scan.ts';
    let instance;
    export default {async fetch(request,env){
      instance ??= crypto.randomUUID();const db=env.DB;
      const {pathname:path}=new URL(request.url);const body=request.method==='POST'?await request.json():{};
      if(path==='/setup'){await installScanFixture(db);await mixed(env);return Response.json({instance,scanSchema});}
      if(path==='/expand'){for(let i=body.start;i<body.end;i++)await expand(env,i);return Response.json(true);}
      if(path==='/measure')return Response.json(await exercise(env,body.extra,8));
      if(path==='/control')return Response.json(await reconcileSports(db));
      if(path==='/pending'){const s=await startScan(db,3);await advanceScan(db,s.id,s.checksum);return Response.json(await pauseScan(db,s.id));}
      if(path==='/resume'){
        let s=await checkpoint(db,body.id);
        while(!['failed','published'].includes(s.status))s=await advanceScan(db,s.id,s.checksum);
        return Response.json(s);
      }
      if(path==='/state')return Response.json({instance,state:await checkpoint(db,body.id)});
      if(path==='/report')return command(env,{command:'show sports reconciliation '+body.id+' page 1'});
      throw Error('unsupported fixture route');
    }};`,
    },
    bundle: true,
    write: false,
    platform: "neutral",
    format: "esm",
    mainFields: ["module", "main"],
    conditions: ["worker", "browser"],
    external: ["cloudflare:*", "node:*"],
  });
  const path = await mkdtemp(join(tmpdir(), "scan-drill-"));
  const open = (directory) =>
    new Miniflare(
      convertV4MiniflareOptions({
        resourcePersistencePath: directory,
        cf: false,
        workers: [
          {
            name: "restart",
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
  let worker;
  async function call(path, body) {
    const response = await worker.dispatchFetch("https://portal.test" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer synthetic-test-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    assert.ok(response.ok, text);
    return JSON.parse(text);
  }
  const migrations = (
    await readD1Migrations("./apps/worker/d1/migrations")
  ).filter((m) => /^(004[2-7]|005[34])_/.test(m.name));
  async function initialize(directory) {
    worker = open(directory);
    const db = await worker.getD1Database("DB");
    for (const m of migrations)
      await db.batch(m.queries.map((q) => db.prepare(q)));
    return call("/setup");
  }
  async function snapshot(id) {
    const { state } = await call("/state", { id });
    const db = await worker.getD1Database("DB");
    const schema = (
      await db
        .prepare(
          `SELECT name,sql FROM sqlite_master WHERE (name GLOB 'sports_*' OR name GLOB 'bemax_command_*' OR name GLOB 'scan_*') ORDER BY name`,
        )
        .all()
    ).results;
    const hashes = {};
    for (const { name, sql } of schema.filter((x) =>
      /^CREATE TABLE/i.test(x.sql),
    )) {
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
    return { state, schema: digest(schema), hashes };
  }
  async function close() {
    await worker.dispose();
    worker = null;
  }
  try {
    const source = join(path, "original");
    const { instance, scanSchema } = await initialize(source);
    const schema = [...migrations, ...scanSchema];
    const control = await call("/control");
    const pending = await call("/pending");
    assert.equal(pending.status, "interrupted");
    assert.equal(pending.pages, 1);
    const { id } = pending;
    const inspect = async (directory) => {
      worker = open(directory);
      try {
        assert.notEqual((await call("/state", { id })).instance, instance);
        return await snapshot(id);
      } finally {
        await close();
      }
    };
    const before = await snapshot(id);
    await close();
    const interrupted = await backup(path, source, schema, before);
    await assert.rejects(
      restore(path, interrupted, migrations, inspect),
      /Migration mismatch/,
    );
    const directory = await restore(path, interrupted, schema, inspect);
    worker = open(directory);
    assert.deepEqual((await call("/state", { id })).state, pending);
    const published = await call("/resume", { id });
    assert.equal(published.digest, control.digest);
    assert.equal(published.boundary, pending.boundary);
    const completed = await snapshot(id);
    await close();
    const archive = await backup(path, directory, schema, completed);
    const reopened = await restore(path, archive, schema, inspect);
    worker = open(reopened);
    assert.deepEqual(await call("/resume", { id }), published);
    assert.deepEqual(await snapshot(id), completed);
    const report = await call("/report", { id });
    assert.deepEqual(report.records, control.records.slice(0, 3));
    await close();
    console.log(
      "RESTORE",
      JSON.stringify({
        control: control.digest,
        restored: published.digest,
        interrupted: interrupted.checksum,
        published: archive.checksum,
        checkpoint: pending.checksum,
      }),
    );
    await appendFile(
      join(archive.directory, archive.metadata.files[0][0]),
      "damage",
    );
    await assert.rejects(
      restore(path, archive, schema, inspect),
      /Backup file mismatch/,
    );
    for (const extra of [0, 4, 16, 64]) {
      await initialize(join(path, "size-" + extra));
      for (let i = 0; i < extra; i += 4)
        await call("/expand", { start: i, end: i + 4 });
      const started = performance.now();
      const result = await call("/measure", { extra });
      result.wallMs = Math.round(performance.now() - started);
      assert.equal(result.run.counts.total, 12 + extra * 2);
      assert.equal(result.run.counts.blocked, 7);
      assert.equal(result.run.counts.complete, 1 + extra);
      assert.equal(result.run.sampleSize, 9 + extra);
      assert.ok(result.stats.peak <= result.size);
      if (!extra) {
        const prior = await call("/control");
        assert.equal(result.run.digest, prior.digest);
        assert.deepEqual(result.run.counts, prior.counts);
        const primary = {};
        for (const row of prior.records)
          primary[row.status] = (primary[row.status] ?? 0) + 1;
        assert.deepEqual(primary, {
          COMPLETE: 1,
          ABSTENTION: 3,
          LEGACY_NO_EVIDENCE: 2,
          INCOMPLETE: 1,
          MISSING_REFERENCE: 1,
          IDENTITY_CONFLICT: 2,
          FINGERPRINT_MISMATCH: 2,
        });
        result.primary = primary;
      }
      console.log("MEASURE", JSON.stringify(result));
      await close();
    }
    const page = await build({
      entryPoints: ["apps/pages/src/pages/sports/AccuracyCenter.tsx"],
      platform: "node",
      bundle: true,
      write: false,
      format: "cjs",
      jsx: "automatic",
      packages: "external",
      define: { "import.meta.env.VITE_API_URL": '""' },
    });
    const mod = { exports: {} };
    new Function("module", "exports", "require", page.outputFiles[0].text)(
      mod,
      mod.exports,
      createRequire(import.meta.url),
    );
    const html = renderToStaticMarkup(
      createElement(mod.exports.default, { report }),
    );
    assert.ok(html.includes("Published · Page 1 of 4"));
    for (const status of [
      "pending",
      "running",
      "interrupted",
      "failed",
      "completed",
    ]) {
      const partial = renderToStaticMarkup(
        createElement(mod.exports.default, { report: { ...report, status } }),
      );
      assert(
        partial.includes(status) &&
          partial.includes("No published findings") &&
          !partial.includes("<table"),
      );
    }
    if (process.env.SPORTS_FIXTURE_PREVIEW === "1")
      await writeFile(
        join(tmpdir(), "wp007-preview.html"),
        `<!doctype html><meta charset="utf-8"><title>Private reconciliation</title><style>body{font:15px system-ui;margin:3%;color:#19334b}td,th{text-align:left;border-bottom:1px solid #ddd;padding:12px;overflow-wrap:anywhere}th{background:#eff5fa}table{width:100%;border-collapse:collapse}p{color:#476477}</style>${html}`,
      );
  } finally {
    await worker?.dispose();
    await rm(path, { recursive: true, force: true });
  }
});
