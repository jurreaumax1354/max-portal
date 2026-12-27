import { partition } from "./scripts/marketplace-schema.mjs";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import marketplace from "./tests/unit/vitest.marketplace.config.ts";
const migrations = await readD1Migrations("./apps/worker/d1/migrations");
const workers = {
  plugins: [
    cloudflareTest({
      remoteBindings: false,
      wrangler: { configPath: "./wrangler.toml" },
      miniflare: {
        d1Databases: ["DB", "OTHER_DB", "PAYMENT_TEST_DB"],
        bindings: {
          TEST_OPENAPI: execFileSync(process.execPath, [fileURLToPath(new URL("./node_modules/@redocly/cli/bin/cli.js", import.meta.url)), "bundle", fileURLToPath(new URL("./openapi/openapi.yaml", import.meta.url)), "--ext", "json"], { encoding: "utf8" }),
          GOVERNOR_API_TOKEN: "synthetic-test-token",
          STAFF_CREDENTIALS: JSON.stringify([{ id: "operator", role: "Operator", tokenSha256: createHash("sha256").update("synthetic-operator-token").digest("hex") }, { id: "second-governor", role: "Governor", tokenSha256: createHash("sha256").update("synthetic-second-governor-token").digest("hex") }]),
          WORKFLOW_CURSOR_SIGNING_KEY: "synthetic-cursor-key-32-characters-long",
          BEEMAX_REASONING_PROVIDER: "",
          MAX_CORE_SCHEMA: readFileSync(new URL("./max-core/storage/schema.sql", import.meta.url), "utf8"),
          TEST_RUNTIME_SEED: readFileSync(new URL("./apps/worker/d1/runtime-icv-seed.sql", import.meta.url), "utf8"),
          TEST_ROLLBACKS: Object.fromEntries(["0021_workflow_history", "0022_security_audit", "0023_security_escalation_archive", "0024_icv_registry_foundation", "0025_icv_metadata_audit", "0026_research_runtime", "0027_demonstration_completion", "0028_staff_sessions", "0029_capability_registry", "0030_runtime_observability", "0031_research_orchestration", "0032_research_execution_leases", "0033_research_startup", "0034_project_orchestration", "0035_project_icv_executor", "0036_marketplace_seller_submissions", "0037_block_unverified_wardrobe_payments", "0038_sports_observations", "0039_proof_worlds", "0040_project_factory_handoff", "0041_chess_reviews", "0042_bemax_governor_commands", "0048_max_layer_discovery", "0049_bemax_conversation_projects", "0050_max_layer_sequential_workflows", "0051_marketplace_owner_submissions", "0052_research_assignment_revocation_reconciliation", "0057_sports_investigations", "0059_marketplace_publications"].map((migration) => [migration, readFileSync(new URL(`./apps/worker/d1/rollbacks/${migration}.down.sql`, import.meta.url), "utf8")])),
          TEST_EVIDENCE: (await readD1Migrations("./apps/worker/d1/proposals/mmos-v1")).filter(m => !m.name.endsWith(".down.sql")),
          TEST_MIGRATIONS: migrations,
          TEST_MARKET: partition(migrations, "staging").market,
          TEST_PAYMENT_MIGRATIONS: await readD1Migrations("./apps/customer-payments/migrations"),
        },
      },
    }),
  ],
  test: {
    name: "workers",
    exclude: [...configDefaults.exclude, "tests/playwright/**", ...marketplace.test.include],
    include: [
      "apps/worker/test/**/*.test.ts",
      "tests/**/*.spec.ts",
      "tests/**/*.test.ts",
      "apps/pages/src/api/__tests__/**/*.test.ts",
    ],
  },
};

// Keep Node SQLite and filesystem suites in the same regression gate without
// installing Worker bindings in the Node runtime.
export default defineConfig({
  test: {
    projects: [
      workers,
      { test: { ...marketplace.test, name: "marketplace-node", environment: "node" } },
    ],
  },
});
