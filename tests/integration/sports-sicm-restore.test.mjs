import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { backup, restore } from "./sports-local-backup.mjs";

test("synthetic SICM research: upgrade WP011, recreate Worker, restore and verify both cutoffs", async () => {
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
 import {setup} from './apps/worker/test/sports-pregame.fixture.ts';
 import {seedPanels,history} from './apps/worker/test/sports-sicm.fixture.ts';
 import {at} from './apps/worker/test/sports-matchup.fixture.ts';
 import {freezeMatchup} from './apps/worker/src/sports-matchup.ts';
 import {readSicm} from './apps/worker/src/sports-sicm.ts';
 export default {async fetch(request,env){const db=env.DB; const path=new URL(request.url).pathname;
 if(path==='/legacy'){await setup(db);await seedPanels(db);return Response.json(await freezeMatchup(db,'research',at(10)))}
 const ids=(await db.prepare('SELECT id FROM sports_sicm_assessments ORDER BY id').all()).results;
 const prior=[];for(const {id} of ids) prior.push(await readSicm(db,id));
 const records=await history(db);
 return Response.json({records,prior,legacy:await freezeMatchup(db,'research',at(10)),count:await db.prepare('SELECT count(*) n FROM sports_sicm_assessments').first('n')});}}`,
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
  const root = await mkdtemp(join(tmpdir(), "sicm-"));
  const source = join(root, "source");
  async function inspect(dir, seed = false) {
    const worker = new Miniflare(
      convertV4MiniflareOptions({
        resourcePersistencePath: dir,
        cf: false,
        workers: [
          {
            name: "sicm",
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
      if (!seed) {
        const { prior, ...state } = await call("inspect");
        assert.deepEqual(
          prior,
          [...state.records].sort((a, b) => a.id.localeCompare(b.id)),
        );
        return state;
      }
      const db = await worker.getD1Database("DB");
      let legacy;
      for (const m of migrations) {
        if (m.name.startsWith("0056_")) legacy = await call("legacy");
        await db.batch(m.queries.map((q) => db.prepare(q)));
      }
      const { prior, ...state } = await call("seed");
      assert.deepEqual(prior, []);
      assert.deepEqual(state.legacy, legacy);
      assert.equal(state.count, 4);
      assert.equal(state.records[0].ci, null);
      assert.equal(state.records[2].ci, 23);
      return state;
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
    for (const a of initial.records)
      console.log(
        "Synthetic SICM",
        a.cutoff,
        a.team,
        a.ci,
        a.id,
        a.snapshotId,
        a.specHash,
      );
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
