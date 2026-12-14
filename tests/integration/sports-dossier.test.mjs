import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";

test("Game Center renders both withheld and supported synthetic dossiers", async () => {
  const root = await mkdtemp(join(tmpdir(), "dossier-"));
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: "dossier",
          modules: true,
          script: "export default {fetch(){return new Response()}}",
          compatibilityDate: "2026-01-01",
          d1Databases: { DB: "synthetic" },
        },
      ],
    }),
  );
  try {
    const db = await worker.getD1Database("DB");
    for (const m of await readD1Migrations("./apps/worker/d1/migrations"))
      if (/^(004[2-7]|005[3456])_/.test(m.name))
        await db.batch(m.queries.map((q) => db.prepare(q)));
    const file = join(root, "render.cjs");
    await build({
      stdin: {
        resolveDir: process.cwd(),
        loader: "tsx",
        contents: `
 import {renderToStaticMarkup} from 'react-dom/server';
 import GameCenter from './apps/pages/src/pages/sports/GameCenter';
 import {seedDossier} from './apps/worker/test/sports-dossier.fixture';
 import {buildDossier} from './apps/worker/src/sports-dossier';
 export async function generate(db){const views=[];for(const id of await seedDossier(db)){
 const dossier=await buildDossier(db,id,{version:'nfl-panel-v1',seed:42,trials:1000});
 views.push(renderToStaticMarkup(<GameCenter dossier={dossier}/>));}return views;}`,
      },
      jsx: "automatic",
      define: { "import.meta.env": "{}" },
      loader: { ".css": "empty" },
      bundle: true,
      platform: "node",
      format: "cjs",
      outfile: file,
    });
    const [early, late] = await (await import(file)).default.generate(db);
    assert.match(early, /Coherence index: Unavailable/);
    assert.match(early, /Withheld: No supported measures/);
    assert.doesNotMatch(early, /Favors |1000 trials per measure/);
    assert.match(late, /Structural conflict/);
    assert.match(late, /Favors h/);
    assert.match(late, /Favors a/);
    assert.match(late, /1000 trials per measure/);
    assert.match(late, /MAX-PREDICT: abstain/);
    assert.match(late, /nfl-common-support-v1/);
    if (process.env.SPORTS_REVIEW_HTML)
      await writeFile(
        process.env.SPORTS_REVIEW_HTML,
        `<!doctype html><!-- CodeRabbit generated synthetic local review --><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MAX-SPORTS · Matchup intelligence</title><style>body{font:16px/1.55 system-ui;background:#f3f6fa;color:#19324a;margin:3% auto;padding:0 4%;max-width:1080px}.panel,header{padding:1.2rem;border:1px solid #d6e0ea;background:white;border-radius:14px;margin:1rem 0;overflow:auto}h1,h2,h3{line-height:1.2;margin:.5em 0}summary,.eyebrow{color:#00665d;font-weight:600}summary{cursor:pointer;padding:.6rem 0}details+details,td,th{border-top:1px solid #e0e8ed}td,th{padding:.6rem;text-align:left}details[open]>summary{color:#234894}</style>${late}<details><summary>Inspect earlier cutoff · incomplete evidence</summary>${early}</details>`,
      );
  } finally {
    await worker.dispose();
    await rm(root, { force: true, recursive: true });
  }
});
