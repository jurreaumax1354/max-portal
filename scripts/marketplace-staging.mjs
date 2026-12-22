// Offline only. Materialise the same customer-only plan used by Miniflare.
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { partition } from "./marketplace-schema.mjs";
const dir = process.argv[2];
if (!dir) throw Error("Supply a NEW private output directory");
const plan = partition(
  await readD1Migrations("apps/worker/d1/migrations"),
  "staging",
).market;
mkdirSync(dir, { mode: 0o700 });
mkdirSync(dir + "/migrations");
const db = new DatabaseSync(":memory:");
for (const [i, m] of plan.entries()) {
  const sql = m.queries.map((q) => q.trim().replace(/;$/, "") + ";").join("\n");
  db.exec(sql);
  writeFileSync(
    dir +
      "/migrations/" +
      String(i + 1).padStart(4, "0") +
      "_" +
      m.name.replace(/\.sql$/, "") +
      ".sql",
    sql,
  );
}
// D1 restricts integrity_check. Keep the full scan on local SQLite copies.
const d1Check = "PRAGMA quick_check; PRAGMA foreign_key_check;";
writeFileSync(dir + "/payment-check.sql", d1Check);
const check =
  d1Check + " SELECT environment,mode FROM marketplace_domain; SELECT name FROM sqlite_schema WHERE name IN ('staff_sessions','security_audit','products','factory_runs');";
writeFileSync(dir + "/check.sql", check);
if (
  db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
  db.prepare("PRAGMA foreign_key_check").all().length ||
  db
    .prepare(
      "SELECT name FROM sqlite_schema WHERE name IN ('staff_sessions','security_audit','products','factory_runs')",
    )
    .get()
)
  throw Error("Isolation check failed");
const id = "REPLACE_WITH_NEW_STAGING_UUID",
  site = "https://replace.invalid";
const base = {
  compatibility_date: "2026-04-01",
  workers_dev: false,
  preview_urls: false,
  d1_databases: [
    {
      binding: "MARKETPLACE_DB",
      database_name: "marketplace-private-staging",
      database_id: id,
      migrations_dir: "migrations",
    },
  ],
  vars: { MARKETPLACE_DOMAIN: "staging", ENVIRONMENT: "staging" },
};
const write = (name, config) =>
  writeFileSync(dir + "/" + name + ".json", JSON.stringify(config, null, 2));
write("market", {
  ...base,
  name: "marketplace-private-staging",
  main: resolve("apps/worker/src/marketplace-worker.ts"),
  assets: {
    directory: resolve("apps/marketplace/dist"),
    binding: "ASSETS",
    not_found_handling: "single-page-application",
    run_worker_first: ["/api/*"],
  },
  vars: { ...base.vars, MARKETPLACE_ORIGIN: site, ALLOWED_ORIGINS: site },
  services: [
    ["PAYMENTS", "customer-payments-test"],
    ["CUSTOMER_IDENTITY", "customer-identity-staging"],
    ["DOWNLOADS", "replace-approved-grant-staging"],
  ].map(([binding, service]) => ({ binding, service })),
});
write("control", {
  ...base,
  name: "marketplace-oversight-staging",
  services: [
    {
      binding: "PAYMENT_REPORT",
      service: "marketplace-payment-report-staging",
    },
  ],
  main: resolve("apps/worker/src/marketplace-control.ts"),
  vars: {
    ...base.vars,
    MARKETPLACE_CONTROL_REVOKED: "true",
    MARKETPLACE_CONTROL_UNTIL: "0",
  },
});
write("identity", {
  name: "customer-identity-staging",
  main: resolve("apps/customer-identity/src/index.ts"),
  compatibility_date: base.compatibility_date,
  workers_dev: false,
  preview_urls: false,
  vars: {
    MARKETPLACE_ORIGIN: site,
    ENVIRONMENT: "staging",
    OIDC_CLIENT_ID: "REPLACE_STAGING_CLIENT",
    OIDC_ISSUER: "https://issuer.invalid",
  },
});
write("payments", {
  name: "customer-payments-test",
  main: resolve("apps/customer-payments/src/index.ts"),
  compatibility_date: base.compatibility_date,
  workers_dev: false,
  preview_urls: false,
  vars: { MARKETPLACE_ORIGIN: site, ENVIRONMENT: "staging" },
  d1_databases: [
    {
      binding: "DB",
      database_name: "marketplace-payments-staging",
      database_id: "REPLACE_WITH_NEW_PAYMENT_UUID",
      migrations_dir: resolve("apps/customer-payments/migrations"),
    },
  ],
});
write("report", {
  name: "marketplace-payment-report-staging",
  main: resolve("apps/customer-payments/src/report.ts"),
  compatibility_date: base.compatibility_date,
  workers_dev: false,
  preview_urls: false,
  vars: { ENVIRONMENT: "staging" },
  d1_databases: [
    {
      binding: "DB",
      database_name: "marketplace-payments-staging",
      database_id: "REPLACE_WITH_NEW_PAYMENT_UUID",
    },
  ],
});
write("hook", {
  name: "marketplace-payment-hook-staging",
  main: resolve("apps/customer-payments/src/provider-hook.ts"),
  compatibility_date: base.compatibility_date,
  workers_dev: false,
  preview_urls: false,
  vars: { ENVIRONMENT: "staging", PROVIDER: "unconfigured", WEBHOOK_URL: "" },
  d1_databases: [
    {
      binding: "DB",
      database_name: "marketplace-payments-staging",
      database_id: "REPLACE_WITH_NEW_PAYMENT_UUID",
    },
  ],
});
write("portal-overlay", {
  vars: {
    MARKETPLACE_DOMAIN: "staging",
    MARKETPLACE_CONTROL_REVOKED: "true",
    MARKETPLACE_CONTROL_UNTIL: "0",
  },
  services: [
    {
      binding: "MARKETPLACE_CONTROL",
      service: "marketplace-oversight-staging",
    },
  ],
});
console.log(
  JSON.stringify({
    groups: plan.map((m) => m.name),
    tables: db
      .prepare("SELECT name FROM sqlite_schema WHERE type='table'")
      .all(),
    integrity: "ok",
  }),
);
