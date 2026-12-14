import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { backup, restore } from "./sports-local-backup.mjs";

test("synthetic NFL dossier: reopen frozen cutoffs, restore, render private Game Center", async () => {
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
 import {setup} from './apps/worker/test/sports-pregame.fixture.ts';
 import {seedGeometry} from './apps/worker/test/sports-geometry.fixture.ts';
 import {at} from './apps/worker/test/sports-matchup.fixture.ts';
 import {freezeMatchup} from './apps/worker/src/sports-matchup.ts';
 import {analyzeGeometry} from './apps/worker/src/sports-geometry.ts';
 import {buildDossier} from './apps/worker/src/sports-dossier.ts';
 import {seedPanels} from './apps/worker/test/sports-sicm.fixture.ts';
 export default {async fetch(request,env){const db=env.DB;
 if(new URL(request.url).pathname==='/seed'){await setup(db);await seedGeometry(db);await seedPanels(db);for(const h of [10,16])await freezeMatchup(db,'research',at(h))}
 const ids=(await db.prepare('SELECT id FROM sports_matchup_snapshots ORDER BY cutoff').all()).results;
 const reports=[];for(const r of ids)reports.push({gameCenter:await buildDossier(db,r.id,{version:'nfl-panel-v1',seed:42,trials:1000}),plays:(await analyzeGeometry(db,r.id)).report.samples.length});return Response.json(reports)}}`,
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
      initial.map((r) => r.plays),
      [30, 60],
    );
    for (const r of initial)
      console.log(
        "Synthetic dossier",
        r.gameCenter.geometry.cutoff,
        r.gameCenter.geometry.snapshotId,
        r.gameCenter.dossierId,
        JSON.stringify(
          r.gameCenter.comparisons.map((c) => [
            c.metric,
            c.change,
            c.beneficiary,
            c.support,
          ]),
        ),
      );
    const ui = await build({
      stdin: {
        resolveDir: process.cwd(),
        loader: "tsx",
        contents: `
    import {renderToStaticMarkup} from 'react-dom/server';
    import GameCenter from './apps/pages/src/pages/sports/GameCenter';
    export default research=>renderToStaticMarkup(<GameCenter dossier={research}/>);`,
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
    const early = render(initial[0].gameCenter);
    assert.match(html, /COMPLETE_RESEARCH/);
    assert.match(html, /Coherence index: 23/);
    assert.match(html, /Research abstention: no prediction version to grade/);
    assert.match(early, /Coherence index: Unavailable/);
    assert.match(early, /Withheld: No supported measures/);
    assert.ok(initial[0].gameCenter.runs.every((r) => r.executedTrials === 0));
    assert.equal(initial[1].gameCenter.prediction.decision, "abstain");
    assert.equal(initial[1].gameCenter.accuracy.gradeEligible, false);
    assert.doesNotMatch(render(undefined), /Opportunity mix|Coherence index/);
    if (process.env.SPORTS_REVIEW_HTML)
      await writeFile(
        process.env.SPORTS_REVIEW_HTML,
        `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="generator" content="CodeRabbit"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Game Center · Synthetic NFL research</title><style>body{font:16px/1.5 system-ui;margin:3% auto;padding:0 4%;max-width:1020px;color:#163347;background:#eef3f6}header.panel{background:#12364b;color:white;border-top:5px solid #37c9a1}h1{font-size:clamp(27px,5vw,46px);margin:10px 0;letter-spacing:-.04em}h2,h3{margin:0 0 10px;letter-spacing:-.025em}summary{cursor:pointer;color:#006858;padding:10px 0;font-weight:600}details{border-top:1px solid #dae6e9}.panel{background:white;border-radius:14px;padding:24px;margin:16px 0}small,footer{color:#4d6472}.eyebrow{font-size:12px;font-weight:700;letter-spacing:.12em;color:#8aefcf}body>details>summary{font-size:18px}</style><body><details><summary>Inspect earlier cutoff · 10:00 UTC / Partial</summary>${early}</details>${html}</body></html>`,
      );
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
