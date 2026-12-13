// Run with node --test. Each Miniflare owns a fresh workerd process; only its private D1 directory survives.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";

test("reopen frozen evidence and abstentions, replay, correct, then reopen the complete private chain", async () => {
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
    import { bemaxCommandsApi } from './apps/worker/src/routes/bemax-commands.ts';
    import * as ledger from './services/sports-accuracy/history.ts';
    import {capturePregame, inspectEvidence, replayPregame} from './apps/worker/src/sports-pregame.ts';
    import {setup, forecast, abstain, settle} from './apps/worker/test/sports-pregame.fixture.ts';
    let instance;
    export default {async fetch(request,env){
      instance ??= crypto.randomUUID(); const path=new URL(request.url).pathname;
      if(path==='/seed'){
        await setup(env.DB);
        await capturePregame(env,abstain);
        await capturePregame(env,forecast);
        return Response.json(instance);
      }
      if(path==='/instance') return Response.json(instance);
      if(path==='/settle') return Response.json(await settle(env.DB));
      if(path==='/replay') return Response.json(await replayPregame(env.DB,'run'));
      return bemaxCommandsApi(request,env,{...ledger,inspectEvidence});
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
  try {
    worker = open();
    const db = await worker.getD1Database("DB");
    const migrations = await readD1Migrations("./apps/worker/d1/migrations");
    for (const migration of migrations.filter((m) =>
      /^(004[2-7]|005[34])_/.test(m.name),
    ))
      await db.batch(migration.queries.map((sql) => db.prepare(sql)));
    const preview = (command) =>
      call("/api/bemax/commands/preview", { command });
    const read = (id = "run") => preview("show sports evidence " + id);
    const initial = await call("/seed");
    const original = await read(),
      skipped = await read("skip");
    assert.equal(original.complete, false);
    assert.equal(original.replay, null);
    assert.equal(skipped.snapshot.reason, "Research only");
    await worker.dispose();
    worker = open();
    const second = await call("/instance");
    assert.notEqual(second, initial);
    assert.deepEqual(await read(), original);
    assert.deepEqual(await read("skip"), skipped);
    const receipt = await call("/replay");
    assert.equal(receipt.status, "verified");
    assert.equal(
      receipt.computed_hash,
      "80974d2fb6038dcdad59215339465df7603c4b646bc4ff36145613b6f0386c20",
    );
    assert.equal((await call("/settle")).count, 1);
    const first = await read();
    assert.equal(first.grades.length, 1);
    const { proposalId } = await preview(
      "correct sports result research legacy:research revised 3-7 fixture://review Correct score",
    );
    await call("/api/bemax/commands/execute", {
      proposalId,
      confirmation: true,
    });
    const chain = await read();
    assert.equal(chain.complete, true);
    assert.deepEqual(chain.snapshot, original.snapshot);
    assert.deepEqual(chain.simulation, original.simulation);
    assert.deepEqual(chain.grades[0], first.grades[0]);
    assert.equal(chain.grades.length, 2);
    assert.equal(chain.grades[1].proposal_id, proposalId);
    assert.equal(chain.grades[1].previous_result_id, chain.grades[0].id);
    assert.equal(
      chain.grades[1].prediction_version_id,
      original.simulation.input.predictionVersionId,
    );
    await worker.dispose();
    worker = open();
    assert.notEqual(await call("/instance"), second);
    assert.deepEqual(await call("/replay"), receipt);
    assert.deepEqual(await read(), chain);
    assert.deepEqual(await read("skip"), skipped);
    const reopened = await worker.getD1Database("DB");
    assert.deepEqual(
      (await reopened.prepare("PRAGMA foreign_key_check").all()).results,
      [],
    );
    await reopened.prepare("DROP TRIGGER sports_pregame_no_update").run();
    await reopened
      .prepare(
        "UPDATE sports_pregame_assessments SET snapshot_hash=zeroblob(64) WHERE id='run'",
      )
      .run();
    await assert.rejects(read(), /Evidence unavailable/);
    assert.equal(
      await reopened
        .prepare("SELECT COUNT(*) AS n FROM sports_grade_revisions")
        .first("n"),
      4,
    );
  } finally {
    await worker?.dispose();
    await rm(path, { recursive: true, force: true });
  }
});
