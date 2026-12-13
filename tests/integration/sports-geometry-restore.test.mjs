import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { backup, restore } from "./sports-local-backup.mjs";

test("synthetic NFL geometry: reopen frozen cutoffs, restore, render private Game Center", async () => {
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
 import {setup} from './apps/worker/test/sports-pregame.fixture.ts';
 import {seedGeometry} from './apps/worker/test/sports-geometry.fixture.ts';
 import {at} from './apps/worker/test/sports-matchup.fixture.ts';
 import {freezeMatchup} from './apps/worker/src/sports-matchup.ts';
 import {analyzeGeometry} from './apps/worker/src/sports-geometry.ts';
 export default {async fetch(request,env){const db=env.DB;
 if(new URL(request.url).pathname==='/seed'){await setup(db);await seedGeometry(db);for(const h of [10,16])await freezeMatchup(db,'research',at(h))}
 const ids=(await db.prepare('SELECT id FROM sports_matchup_snapshots ORDER BY cutoff').all()).results;
 const reports=[];for(const r of ids)reports.push(await analyzeGeometry(db,r.id));return Response.json(reports)}}`,
    },
    bundle: true,
    write: false,
    platform: "neutral",
    format: "esm",
    mainFields: ["module", "main"],
    conditions: ["worker", "browser"],
    external: ["cloudflare:*", "node:*"],
  });
  const migrations = (
    await readD1Migrations("./apps/worker/d1/migrations")
  ).filter((m) => /^(004[2-7]|005[3456])_/.test(m.name));
  const root = await mkdtemp(join(tmpdir(), "geometry-"));
  const source = join(root, "source");
  async function inspect(dir, seed = false) {
    const worker = new Miniflare(
      convertV4MiniflareOptions({
        resourcePersistencePath: dir,
        cf: false,
        workers: [
          {
            name: "geometry",
            modules: true,
            script: bundle.outputFiles[0].text,
            compatibilityDate: "2026-01-01",
            compatibilityFlags: ["nodejs_compat"],
            d1Databases: { DB: "synthetic" },
          },
        ],
      }),
    );
    try {
      const call = async (path) => {
        const res = await worker.dispatchFetch("https://fixture.test/" + path);
        const text = await res.text();
        assert.ok(res.ok, text);
        return JSON.parse(text);
      };
      if (!seed) return await call("inspect");
      const db = await worker.getD1Database("DB");
      for (const m of migrations)
        await db.batch(m.queries.map((q) => db.prepare(q)));
      return await call("seed");
    } finally {
      await worker.dispose();
    }
  }
  try {
    const initial = await inspect(source, true);
    assert.deepEqual(await inspect(source), initial);
    const archive = await backup(root, source, migrations, initial);
    const copy = await restore(root, archive, migrations, inspect);
    assert.deepEqual(await inspect(copy), initial);
    assert.deepEqual(
      initial.map((r) => r.report.samples.length),
      [30, 60],
    );
    for (const r of initial)
      console.log(
        "Synthetic geometry",
        r.report.cutoff,
        r.report.snapshotId,
        r.digest,
      );
    const ui = await build({
      stdin: {
        resolveDir: process.cwd(),
        loader: "tsx",
        contents: `
    import {renderToStaticMarkup} from 'react-dom/server';
    import GameCenter from './apps/pages/src/pages/sports/GameCenter';
    export default research=>renderToStaticMarkup(<GameCenter research={research}/>);`,
      },
      jsx: "automatic",
      define: { "import.meta.env": "{}" },
      loader: { ".css": "empty" },
      bundle: true,
      format: "cjs",
      platform: "node",
      write: false,
    });
    const file = join(root, "review.cjs");
    await writeFile(file, ui.outputFiles[0].text);
    const render = (await import(file)).default.default;
    const html = render(initial[1].gameCenter);
    assert.match(html, /Synthetic NFL research/);
    assert.match(html, /2\/10 · 20.0%/);
    assert.match(html, /2\/20 · 10.0%/);
    assert.match(render(initial[0].gameCenter), /No exposure/);
    assert.doesNotMatch(render(undefined), /NFL matchup research/);
    if (process.env.SPORTS_REVIEW_HTML)
      await writeFile(
        process.env.SPORTS_REVIEW_HTML,
        `<!doctype html><meta charset="utf-8"><title>Game Center · Synthetic NFL research</title><style>body{font:16px/1.5 system-ui;margin:3% auto;padding:0 4%;max-width:1100px;color:#172a3a}h2,h3,.eyebrow{color:#006858}table{border-collapse:collapse;width:100%}td,th{padding:10px;border-bottom:1px solid #dce6e4;text-align:left}td:nth-child(2),td:nth-child(3){white-space:nowrap}summary{cursor:pointer;color:#006858;margin:1em 0}.panel{overflow:auto}button{padding:6px}</style>${html}`,
      );
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
