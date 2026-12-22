// Offline only: boot the generated entry points without routes, secrets or remote services.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readD1Migrations } from "@cloudflare/vitest-plugin";

test("private staging: closed Worker probes with Portal and external services absent", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "private-probes-"));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const root = join(dir, "staging");
  execFileSync(process.execPath, ["scripts/marketplace-staging.mjs", root]);
  const probes = [
    ["market", "GET", "https://replace.invalid/api/products", 200],
    ["identity", "GET", "https://identity.internal/start", 405],
    ["payments", "POST", "https://payments.internal/checkout", 503],
    ["report", "GET", "https://payments.internal/report/absent", 404],
    ["hook", "POST", "https://invalid.example/callback", 403],
    ["control", "GET", "https://marketplace.internal/v1/inspect", 403],
  ];
  const workers = [];
  let outbound = 0;
  for (const [name] of probes) {
    const config = JSON.parse(
      await readFile(join(root, name + ".json"), "utf8"),
    );
    const bundle = await build({
      entryPoints: [config.main],
      bundle: true,
      format: "esm",
      write: false,
      external: ["cloudflare:*", "node:*"],
    });
    workers.push({
      name,
      modules: true,
      script: bundle.outputFiles[0].text,
      compatibilityDate: config.compatibility_date,
      bindings: config.vars,
      d1Databases: Object.fromEntries(
        (config.d1_databases ?? []).map((d) => [d.binding, d.database_name]),
      ),
      outboundService: () => {
        outbound++;
        return new Response(null, { status: 403 });
      },
    });
  }
  const mf = new Miniflare(
    convertV4MiniflareOptions({ cf: false, host: "127.0.0.1", port: 0, workers }),
  );
  t.after(() => mf.dispose());
  for (const [name, binding, path] of [
    ["market", "MARKETPLACE_DB", join(root, "migrations")],
    ["payments", "DB", "apps/customer-payments/migrations"],
  ]) {
    const db = await mf.getD1Database(binding, name);
    for (const migration of await readD1Migrations(path))
      await db.batch(migration.queries.map((sql) => db.prepare(sql)));
    const file = name === "market" ? "check.sql" : "payment-check.sql";
    const sql = await readFile(join(root, file), "utf8");
    const results = await db.batch(
      sql.split(";").filter(q => q.trim()).map(q => db.prepare(q)),
    );
    assert.deepEqual(results[0].results, [{ quick_check: "ok" }]);
    assert.deepEqual(results[1].results, []);
    if (name === "market") {
      assert.deepEqual(results[2].results, [
        { environment: "staging", mode: "disposable" },
      ]);
      assert.deepEqual(results[3].results, []);
    }
  }
  for (const [name, method, url, expected] of probes) {
    const worker = await mf.getWorker(name);
    const response = await worker.fetch(url, { method });
    assert.equal(response.status, expected, name);
    t.diagnostic(name + " " + method + " " + response.status);
    await response.arrayBuffer();
  }
  assert.equal(outbound, 0);
});
