// Offline acceptance only. Never execute submitted SQL or load account credentials.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync, backup } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";

const digest = (data) => createHash("sha256").update(data).digest("hex");
function requireCheck(condition, label) {
  if (!condition) throw Error("Private staging check failed: " + label);
}

async function exercise(root, name, dir, order) {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  requireCheck(
    isDeepStrictEqual(
      files.map((f) => f.slice(0, 9)),
      order,
    ),
    name + " migration sequence",
  );
  const db = new DatabaseSync(join(root, name));
  const manifests = [];
  try {
    for (const file of files) {
      const sql = readFileSync(join(dir, file), "utf8");
      const schema = () =>
        db.prepare("SELECT name,sql FROM sqlite_schema ORDER BY name").all();
      const original = schema();
      db.exec("BEGIN");
      try {
        db.exec(sql);
        // Inject a failed statement before commit; no production or supplied SQL.
        let rejected = false;
        try {
          db.exec("INSERT INTO missing_wp013_table VALUES(1)");
        } catch {
          rejected = true;
        }
        requireCheck(rejected, "failure injection");
      } finally {
        db.exec("ROLLBACK");
      }
      requireCheck(isDeepStrictEqual(original, schema()), file + " rollback");
      db.exec("BEGIN;" + sql + ";COMMIT;");
      manifests.push({ file, sha256: digest(sql), rollback: true });
    }
    if (name === "payments") {
      db.exec(
        "INSERT INTO checkout_sessions(order_id,customer_id,amount,currency,title,return_url,created_at,adapter) VALUES('fixture','synthetic',1,'USD','fixture','',0,'square')",
      );
    } else {
      requireCheck(
        db.prepare("SELECT environment FROM marketplace_domain").get()
          .environment === "staging",
        "domain",
      );
      db.exec(
        "INSERT INTO customer_accounts(id,identity_subject,name) VALUES('fixture','test','synthetic')",
      );
    }
    await backup(db, join(root, name + ".backup"));
  } finally {
    db.close();
  }
  for (const path of [name, name + ".backup"]) {
    const copy = new DatabaseSync(join(root, path), { readOnly: true });
    try {
      requireCheck(
        copy.prepare("PRAGMA integrity_check").get().integrity_check === "ok" &&
          !copy.prepare("PRAGMA foreign_key_check").all().length,
        "integrity",
      );
      const tables = copy
        .prepare("SELECT name FROM sqlite_schema WHERE type='table'")
        .all()
        .map((r) => r.name);
      const forbidden = [
        "staff_sessions",
        "products",
        "factory_runs",
        name === "payments" ? "customer_accounts" : "checkout_sessions",
      ];
      requireCheck(
        !tables.some((t) => forbidden.includes(t)),
        "domain isolation",
      );
      const query =
        name === "payments"
          ? "SELECT 1 FROM sandbox_events WHERE order_id='fixture' AND kind='payment_session_created'"
          : "SELECT 1 FROM customer_accounts WHERE id='fixture'";
      requireCheck(copy.prepare(query).get(), "restored synthetic record");
    } finally {
      copy.close();
    }
  }
  return {
    migrations: manifests,
    restart: true,
    backupReadback: true,
    integrity: "ok",
    foreignKeyErrors: 0,
  };
}

const root = mkdtempSync(join(tmpdir(), "marketplace-preflight-"));
try {
  const reference = join(root, "reference");
  execFileSync(process.execPath, [
    "scripts/marketplace-staging.mjs",
    reference,
  ]);
  const dir = process.argv[2] ?? reference;
  const workers = {};
  for (const key of [
    "identity",
    "payments",
    "hook",
    "report",
    "control",
    "market",
    "portal-overlay",
  ]) {
    const file = key + ".json";
    const raw = readFileSync(join(reference, file));
    requireCheck(
      raw.equals(readFileSync(join(dir, file))),
      key + " template drift",
    );
    const config = JSON.parse(raw);
    requireCheck(
      !config.routes &&
        !config.r2_buckets &&
        !config.triggers &&
        !config.workers_dev &&
        !config.preview_urls,
      key + " exposure",
    );
    if (key === "portal-overlay") {
      requireCheck(
        !config.d1_databases &&
          config.vars.MARKETPLACE_CONTROL_REVOKED === "true",
        "staff boundary",
      );
      continue;
    }
    requireCheck(
      config.workers_dev === false &&
        config.preview_urls === false &&
        config.vars.ENVIRONMENT === "staging",
      key + " environment",
    );
    const customer = ["market", "control"].includes(key);
    const db = config.d1_databases ?? [];
    requireCheck(
      key === "identity"
        ? !db.length
        : db.length === 1 &&
            db[0].database_id ===
              (customer
                ? "REPLACE_WITH_NEW_STAGING_UUID"
                : "REPLACE_WITH_NEW_PAYMENT_UUID"),
      key + " D1",
    );
    requireCheck(
      !(config.services ?? []).some((s) => /portal/i.test(s.service)),
      key + " service",
    );
    workers[key] = {
      name: config.name,
      template: digest(raw),
      entry: digest(readFileSync(config.main)),
      bindings: db.map((x) => x.binding),
      services: config.services ?? [],
    };
  }
  for (const file of ["check.sql", "payment-check.sql"]) {
    requireCheck(
      readFileSync(join(reference, file)).equals(readFileSync(join(dir, file))),
      file + " verification SQL drift",
    );
  }
  const list = (d) => readdirSync(join(d, "migrations")).sort();
  requireCheck(
    isDeepStrictEqual(list(reference), list(dir)),
    "customer migration inventory",
  );
  for (const f of list(reference))
    requireCheck(
      readFileSync(join(reference, "migrations", f)).equals(
        readFileSync(join(dir, "migrations", f)),
      ),
      "customer SQL drift",
    );
  const customer = await exercise(
    root,
    "customer",
    join(reference, "migrations"),
    [
      "0001_0006",
      "0002_0010",
      "0003_0011",
      "0004_0036",
      "0005_0037",
      "0006_0041",
      "0007_0051",
      "0008_0058",
      "0009_0059",
    ],
  );
  const payments = await exercise(
    root,
    "payments",
    "apps/customer-payments/migrations",
    ["0001_chec", "0002_sand", "0003_sand"],
  );
  console.log(
    JSON.stringify({
      workers,
      customer,
      payments,
      classification: "LOCAL SYNTHETIC",
      activation: "BLOCKED",
      provider: null,
    }),
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}
