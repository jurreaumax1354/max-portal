import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";

test("build and reconstruct an offline Game Center comparison from isolated D1", async () => {
  const root = await mkdtemp(join(tmpdir(), "comparison-"));
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: "comparison",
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
 import {comparisonFixtures} from './apps/worker/test/sports-comparison.fixture';
 import {compare,reconstruct} from './services/sports-data/nfl-comparison';
 export async function generate(db){const entries=await comparisonFixtures(db); const report=await compare(entries.slice(0,3));return {entries,report,replayed:await reconstruct(JSON.parse(JSON.stringify(report)))}}`,
      },
      bundle: true,
      platform: "node",
      format: "cjs",
      outfile: file,
    });
    const { entries, report, replayed } = await (
      await import(file)
    ).default.generate(db);
    assert.deepEqual(report, replayed);
    assert.equal(report.coverage.games, 3);
    assert.equal(report.coverage.accuracyEligible, 0);
    const result = await build({
      stdin: {
        resolveDir: process.cwd(),
        loader: "tsx",
        contents: `
 import {createRoot} from 'react-dom/client';
 import ComparisonWorkspace from './apps/pages/src/pages/sports/ComparisonWorkspace';
 const entries=JSON.parse(document.getElementById('entries').textContent);
 createRoot(document.getElementById('root')).render(<ComparisonWorkspace entries={entries}/>);`,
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
    const html = `<!doctype html><!-- CodeRabbit generated synthetic research --><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MAX-SPORTS · Matchup comparison</title><style>body{margin:0;background:#f2f6f8}${output(".css")}</style><div id="root"></div><script id="entries" type="application/json">${JSON.stringify(entries).replaceAll("<", "\\u003c")}</script><script>${output(".js").replace(/<\/script/gi, "<\\/script")}</script></html>`;
    assert.ok(html.includes("nfl-common-support-v1"));
    if (process.env.SPORTS_COMPARISON_DIR) {
      for (const [name, text] of [
        ["index.html", html],
        ["comparison.json", JSON.stringify(report)],
      ])
        await writeFile(join(process.env.SPORTS_COMPARISON_DIR, name), text);
    }
    console.log("Synthetic comparison SHA-256", report.fingerprint);
  } finally {
    await worker.dispose();
    await rm(root, { force: true, recursive: true });
  }
});
