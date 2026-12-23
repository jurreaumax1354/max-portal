import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync, backup } from "node:sqlite";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";

test("exported staging plan: rollback, restart, backup, private service bindings", async (t) => {
  const root = mkdtempSync(tmpdir() + "/staging-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = root + "/closed";
  execFileSync(process.execPath, ["scripts/marketplace-staging.mjs", dir]);
  const config = (name) =>
    JSON.parse(readFileSync(dir + "/" + name + ".json", "utf8"));
  const market = config("market");
  assert.equal(market.workers_dev, false);
  assert.equal(market.preview_urls, false);
  assert.equal(market.vars.MARKETPLACE_DOMAIN, "staging");
  assert.deepEqual(
    market.services.map((s) => s.binding),
    ["PAYMENTS", "CUSTOMER_IDENTITY", "DOWNLOADS"],
  );
  assert.deepEqual(market.d1_databases, config("control").d1_databases);
  assert.equal(market.d1_databases[0].binding, "MARKETPLACE_DB");
  assert.notEqual(
    config("payments").d1_databases[0].database_id,
    market.d1_databases[0].database_id,
  );
  const file = root + "/initial.sqlite";
  let db = new DatabaseSync(file);
  const migrations = readdirSync(dir + "/migrations").sort();
  assert.equal(migrations.length, 9);
  for (const [i, f] of migrations.entries()) {
    const sql = readFileSync(dir + "/migrations/" + f, "utf8");
    if (i === 0) {
      assert.throws(() =>
        db.exec("BEGIN;" + sql + " INSERT INTO nonexistent VALUES(1);"),
      );
      db.exec("ROLLBACK");
      assert.equal(
        db
          .prepare(
            "SELECT count(*) n FROM sqlite_schema WHERE name='marketplace_domain'",
          )
          .get().n,
        0,
      );
    }
    db.exec("BEGIN;" + sql + " COMMIT;");
  }
  db.exec(
    "INSERT INTO customer_accounts(id,identity_subject,name) VALUES('fixture','test','synthetic')",
  );
  await backup(db, root + "/backup.sqlite");
  db.close();
  for (const path of [file, root + "/backup.sqlite"]) {
    db = new DatabaseSync(path);
    assert.equal(
      db.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    assert.equal(
      db.prepare("SELECT environment FROM marketplace_domain").get()
        .environment,
      "staging",
    );
    assert.equal(
      db.prepare("SELECT id FROM customer_accounts").get().id,
      "fixture",
    );
    assert.throws(() => db.prepare("SELECT * FROM staff_sessions"));
    db.close();
  }
});

test("offline staging gate rejects drift before reading any untrusted migration", (t) => {
  const root = mkdtempSync(tmpdir() + "/closed-");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = root + "/package";
  execFileSync(process.execPath, ["scripts/marketplace-staging.mjs", dir]);
  const check = () =>
    execFileSync(process.execPath, ["scripts/check-private-staging.mjs", dir], {
      encoding: "utf8",
      stdio: "pipe",
    });
  const valid = JSON.parse(check());
  assert.equal(valid.activation, "BLOCKED");
  assert.equal(Object.keys(valid.workers).length, 6);
  assert.equal(valid.payments.migrations.length, 3);
  const paymentCheck = dir + "/payment-check.sql";
  const original = readFileSync(paymentCheck);
  writeFileSync(paymentCheck, "SELECT 1;");
  assert.throws(check, /verification SQL drift/);
  writeFileSync(paymentCheck, original);
  const path = dir + "/market.json",
    raw = readFileSync(path);
  const changed = JSON.parse(raw);
  changed.services.push({ binding: "SPORTS_API", service: "max-portal" });
  writeFileSync(path, JSON.stringify(changed, null, 2));
  assert.throws(check, /market template drift/);
  writeFileSync(path, raw);
  writeFileSync(dir + "/migrations/0010_unknown.sql", "SELECT 1;");
  assert.throws(check, /customer migration inventory/);
});
