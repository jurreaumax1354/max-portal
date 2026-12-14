import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";

test("build and reconstruct both leagues alongside WP016 from isolated D1", async () => {
  const root = await mkdtemp(join(tmpdir(), "timeline-"));
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: "timeline",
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
    const file = join(root, "research.cjs");
    await build({
      stdin: {
        resolveDir: process.cwd(),
        contents: `
 import {timelineFixtures} from './apps/worker/test/sports-timeline.fixture';
 import {sources} from './apps/worker/test/sports-studio.fixture';
 import {openGame,restore,saveView} from './services/sports-data/studio/workspace';
 export async function generate(db){
 const entries=await timelineFixtures(db),catalog=await sources(db)
 const reports=await Promise.all(catalog.map(s=>openGame(s,42,'behind')))
 const saved=await Promise.all(reports.map(r=>saveView(r.cut.game.sport+' sample',r)))
 const replayed=await Promise.all(saved.map(x=>restore(catalog,JSON.stringify(x))))
 return {entries:{entries,sources:catalog},saved,reports,replayed}}`,
      },
      bundle: true,
      platform: "node",
      format: "cjs",
      outfile: file,
    });
    const { entries, saved, reports, replayed } = await (
      await import(file)
    ).default.generate(db);
    assert.deepEqual(reports, replayed);
    assert.equal(entries.entries.length, 5);
    for (const r of reports) {
      assert.equal(r.gate.gradeEligible, false);
      assert.equal(r.cut.included.length, 6);
      assert.ok(r.run.distribution);
      assert.equal(r.evaluation.groups.length, 2);
      assert.equal(r.tape.states.length, 4);
    }
    const result = await build({
      stdin: {
        resolveDir: process.cwd(),
        loader: "tsx",
        contents: `
 import {createRoot} from 'react-dom/client';
 import ResearchDesk from './apps/pages/src/pages/sports/ResearchDesk';
 const entries=JSON.parse(document.getElementById('entries').textContent);
 createRoot(document.getElementById('root')).render(<ResearchDesk {...entries}/>);`,
      },
      define: {
        "import.meta.env": "{}",
        "process.env.NODE_ENV": '"production"',
      },
      jsx: "automatic",
      minify: true,
      bundle: true,
      platform: "browser",
      write: false,
      outfile: join(root, "demo.js"),
    });
    const output = (ext) =>
      result.outputFiles.find((f) => f.path.endsWith(ext)).text;
    const html = `<!doctype html><!-- CodeRabbit generated synthetic research --><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MAX-SPORTS · Research desk</title><style>body{margin:0;background:#f2f6f8}${output(".css")}</style><div id="root"></div><script id="entries" type="application/json">${JSON.stringify(entries).replaceAll("<", "\\u003c")}</script><script>${output(".js").replace(/<\/script/gi, "<\\/script")}</script></html>`;
    assert.ok(html.includes("nfl-common-support-v1"));
    if (process.env.SPORTS_DESK_DIR) {
      for (const [name, text] of [
        ["index.html", html],
        ...saved.map((x) => [x.game + ".json", JSON.stringify(x)]),
      ])
        await writeFile(join(process.env.SPORTS_DESK_DIR, name), text);
    }
    console.log(
      "Synthetic investigation digests",
      saved.map((x) => x.digest),
    );
  } finally {
    await worker.dispose();
    await rm(root, { force: true, recursive: true });
  }
});
