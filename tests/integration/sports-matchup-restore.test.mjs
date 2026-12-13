import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { backup, restore } from "./sports-local-backup.mjs";

test("synthetic WP005 upgrade, reopen, cold restore and deterministic matchup selection", async () => {
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
 import {setup,abstain} from './apps/worker/test/sports-pregame.fixture.ts';
 import {capturePregame,inspectEvidence} from './apps/worker/src/sports-pregame.ts';
 import {enroll,at} from './apps/worker/test/sports-matchup.fixture.ts';
 import {observe,freezeMatchup,readMatchup} from './apps/worker/src/sports-matchup.ts';
 export default {async fetch(request,env){const db=env.DB; const path=new URL(request.url).pathname;
 if(path==='/legacy'){await setup(db);await capturePregame(env,abstain);return Response.json(await inspectEvidence(db,'skip'))}
 if(path==='/seed'){const o=await enroll(db);await observe(db,o);await observe(db,{...o,team:'a',value:'a',raw:{synthetic:true,team:'a'},reference:'fixture://alpha/team/a'})}
 const snapshot=await freezeMatchup(db,'research',at(10));
 return Response.json({snapshot,stored:await readMatchup(db,snapshot.id),legacy:await inspectEvidence(db,'skip'),count:await db.prepare('SELECT count(*) n FROM sports_matchup_snapshots').first('n')});}}`,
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
  ).filter((m) => /^(004[2-7]|005[345])_/.test(m.name));
  const root = await mkdtemp(join(tmpdir(), "matchup-"));
  const source = join(root, "source");
  async function inspect(dir, seed = false) {
    const worker = new Miniflare(
      convertV4MiniflareOptions({
        resourcePersistencePath: dir,
        cf: false,
        workers: [
          {
            name: "matchup",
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
      let legacy;
      for (const m of migrations) {
        if (m.name.startsWith("0055_")) legacy = await call("legacy");
        await db.batch(m.queries.map((q) => db.prepare(q)));
      }
      const state = await call("seed");
      assert.deepEqual(state.legacy, legacy);
      assert.deepEqual(state.snapshot, state.stored);
      assert.equal(state.snapshot.completeness, "team-identities-only");
      assert.equal(state.count, 1);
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
    console.log("synthetic matchup SHA-256", initial.snapshot.id);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
