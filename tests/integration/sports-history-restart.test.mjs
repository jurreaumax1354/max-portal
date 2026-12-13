// Run with node --test. Each Miniflare owns a fresh workerd process; only its private D1 directory survives.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";

test("D1 close/reopen and fresh Worker preserve confirmed history, replay and current projections", async () => {
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
    import { bemaxCommandsApi } from './apps/worker/src/routes/bemax-commands.ts';
    import { sportsApi } from './apps/worker/src/routes/sports.ts';
    import { gradePrediction } from './services/sports-accuracy/service.ts';
    import * as ledger from './services/sports-accuracy/history.ts';
    import { seedLegacyGame, amend } from './apps/worker/test/sports-history.fixture.ts';
    let instance;
    export default {async fetch(request,env){
      instance ??= crypto.randomUUID(); const action = new URL(request.url).pathname;
      if(action==='/seed') return Response.json(await seedLegacyGame(env.DB));
      if(action==='/import') return Response.json(await ledger.backfillGrades(env.DB,'fixture'));
      if(action==='/replay') {
        const {current}=await ledger.resultHistory(env.DB,'fixture');
        return Response.json(current.map(row=>gradePrediction({homeWinProbability:row.home_win_probability,
          projectedSpread:row.handicap,projectedTotal:row.projected_total},row.home_score,row.away_score)));
      }
      if(action==='/state') return Response.json({instance,history:await ledger.resultHistory(env.DB,'fixture'),amend});
      if(action.startsWith('/api/sports/')) return sportsApi(request,env);
      return bemaxCommandsApi(request,env,ledger);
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
  const open = () =>
    new Miniflare(
      convertV4MiniflareOptions({
        resourcePersistencePath: path,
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
      headers: { Authorization: "Bearer synthetic-test-token", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    assert.ok(response.ok, text);
    return JSON.parse(text);
  }
  try {
    worker = open();
    const db = await worker.getD1Database("DB");
    const migrations = await readD1Migrations("./apps/worker/d1/migrations");
    for (const migration of migrations.filter((m) => /^004[2-7]_/.test(m.name)))
      await db.batch(migration.queries.map((sql) => db.prepare(sql)));
    assert.equal((await call("/seed")).length, 2);
    const upgrade = migrations.find((m) => m.name.startsWith("0053_"));
    await db.batch(upgrade.queries.map((sql) => db.prepare(sql)));
    assert.equal((await call("/import")).status, "imported");
    const { amend } = await call("/state");
    const preview = await call("/api/bemax/commands/preview", { command: amend });
    const execute = { proposalId: preview.proposalId, confirmation: true };
    const first = await call("/api/bemax/commands/execute", execute);
    const before = await call("/state");
    assert.equal(before.history.history.length, 4);
    assert.equal(before.history.current[0].proposal_id, preview.proposalId);
    assert.equal(before.history.current[0].actor_id, "governor");
    await worker.dispose();
    worker = open();
    const after = await call("/state");
    assert.notEqual(after.instance, before.instance);
    assert.deepEqual(after.history, before.history);
    assert.deepEqual(
      await call("/replay"),
      before.history.current.map((row) => ({
        winCorrect: Boolean(row.win_correct),
        spreadError: row.spread_error,
        spreadAccurate: Boolean(row.spread_accurate),
        totalError: row.total_error,
        totalAccurate: Boolean(row.total_accurate),
        brierScore: row.brier_score,
      })),
    );
    assert.deepEqual(await call("/api/bemax/commands/execute", execute), { result: first.result, replayed: true });
    assert.equal((await call("/import")).status, "already-imported");
    assert.deepEqual(
      await call("/api/bemax/commands/preview", { command: "show sports grades fixture" }),
      before.history,
    );
    const accuracy = await call("/api/sports/accuracy");
    assert.equal(accuracy.sampleSize, 2);
    assert.equal(accuracy.winAccuracy, 0);
    assert.deepEqual((await call("/state")).history, before.history);
  } finally {
    await worker?.dispose();
    await rm(path, { recursive: true, force: true });
  }
});
