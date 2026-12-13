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

test("synthetic cold backup, rejected candidates, fresh restore, restart and private Portal review", async () => {
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
    import { bemaxCommandsApi } from './apps/worker/src/routes/bemax-commands.ts';
    import {mixed,adapter} from './apps/worker/test/sports-reconciliation.fixture.ts';
    import {reconcileSports} from './apps/worker/src/sports-reconciliation.ts';
    let instance;
    export default {async fetch(request,env){
      instance ??= crypto.randomUUID(); const path=new URL(request.url).pathname;
      if(path==='/seed'){await mixed(env);return Response.json(instance);}
      if(path==='/scan')return Response.json({instance,report:await reconcileSports(env.DB)});
      return bemaxCommandsApi(request,env,adapter);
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
  const path = await mkdtemp(join(tmpdir(), "sports-reopen-"));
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
  const snapshot = async (db, report) => {
    const schema = (
      await db
        .prepare(
          `SELECT name,sql FROM sqlite_master WHERE name GLOB 'sports_*' OR name GLOB 'bemax_command_*' ORDER BY name`,
        )
        .all()
    ).results;
    const tables = {};
    for (const { name, sql } of schema.filter((x) =>
      /^CREATE TABLE/i.test(x.sql),
    )) {
      assert.match(name, /^[a-z_]+$/);
      const rows = (
        await db.prepare(`SELECT * FROM ${name} ORDER BY 1,2`).all()
      ).results;
      tables[name] = { count: rows.length, hash: digest(rows) };
    }
    assert.deepEqual(
      (await db.prepare("PRAGMA foreign_key_check").all()).results,
      [],
    );
    return {
      schema: digest(schema),
      tables,
      findings: report.digest,
      counts: report.counts,
      accuracy: report.accuracy,
    };
  };
  try {
    const source = join(path, "source");
    worker = open(source);
    const db = await worker.getD1Database("DB");
    for (const m of migrations)
      await db.batch(m.queries.map((q) => db.prepare(q)));
    const pristineSchema = (await snapshot(db, {})).schema;
    const initial = await call("/seed");
    const before = await call("/scan");
    const expected = await snapshot(db, before.report);
    assert.equal(expected.schema, pristineSchema);
    assert.equal(expected.tables.sports_grade_revisions.count, 23);
    assert.equal(expected.counts.complete, 1);
    await worker.dispose();
    worker = null;
    const archive = await backup(path, source, migrations, expected);
    const secondArchive = await backup(path, source, migrations, expected);
    assert.equal(secondArchive.checksum, archive.checksum);
    const inspect = async (directory) => {
      worker = open(directory);
      try {
        const { instance, report } = await call("/scan");
        assert.notEqual(instance, initial);
        assert.deepEqual(report.records, before.report.records);
        return await snapshot(await worker.getD1Database("DB"), report);
      } finally {
        await worker.dispose();
        worker = null;
      }
    };
    await assert.rejects(
      restore(path, archive, migrations.slice(1), inspect),
      /Migration mismatch/,
    );
    await assert.rejects(
      restore(path, { ...archive, checksum: "broken" }, migrations, inspect),
      /Manifest mismatch/,
    );
    await assert.rejects(
      restore(path, archive, migrations, inspect, AbortSignal.abort()),
      /abort/i,
    );
    await assert.rejects(
      restore(path, archive, migrations, async () => ({})),
      /Restored inventory mismatch/,
    );
    assert.deepEqual(
      (await readdir(path)).filter((n) => n.startsWith("candidate-")),
      [],
    );
    const restored = await restore(path, archive, migrations, inspect);
    assert.deepEqual(await inspect(restored), expected);
    const repeated = await restore(path, archive, migrations, inspect);
    assert.notEqual(restored, repeated);
    worker = open(restored);
    const preview = (command) =>
      call("/api/bemax/commands/preview", { command });
    const report = await preview("show sports reconciliation");
    assert.equal(report.digest, before.report.digest);
    const trace = await preview("show sports evidence run");
    assert.equal(trace.complete, true);
    assert.equal(trace.grades.length, 3);
    const grades = await preview("show sports grades research");
    assert.equal(grades.current.length, 7);
    assert.equal(grades.history.length, 21);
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
    for (const label of [
      "ABSTENTION",
      "No evidence recorded",
      "LEGACY NO EVIDENCE",
      "RECOVERY BLOCKED",
      "r2: incorrect",
      "r3: correct",
      "Synthetic reconciliation",
    ])
      assert.ok(html.includes(label), label);
    assert(!html.includes("fixture://"));
    console.log(
      "SYNTHETIC",
      JSON.stringify({
        expected,
        checksum: archive.checksum,
        executionId: report.executionId,
        examinedAt: report.examinedAt,
      }),
    );
    if (process.env.SPORTS_FIXTURE_PREVIEW === "1")
      await writeFile(
        join(tmpdir(), "wp006-preview.html"),
        `<!doctype html><meta charset="utf-8"><title>Private evidence review</title><style>body{font:15px system-ui;margin:3%;color:#19334b}td,th{text-align:left;border-bottom:1px solid #ddd;padding:12px;overflow-wrap:anywhere}th{background:#eff5fa}table{width:100%;border-collapse:collapse}p{color:#476477}</style>${html}`,
      );
    await appendFile(
      join(archive.directory, archive.metadata.files[0][0]),
      "damage",
    );
    await assert.rejects(
      restore(path, archive, migrations, inspect),
      /Backup file mismatch/,
    );
  } finally {
    await worker?.dispose();
    await rm(path, { recursive: true, force: true });
  }
});
