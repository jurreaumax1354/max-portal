import { defineConfig } from "@playwright/test";

// Staff sign-in and evidence tests cannot use Vite dev's automatic Governor.
const staffTests = /(?:department-discovery|mmos-evidence|mmos-recovery-ui)\.spec\.ts$/;
const staffURL = "http://127.0.0.1:5181";
export default defineConfig({
  testDir: "./tests/playwright",
  testIgnore: "**/marketplace/**",
  workers: 1,
  timeout: 30000,
  use: { baseURL: "http://localhost:5173", browserName: "chromium", trace: "retain-on-failure" },
  projects: [
    { name: "portal", testIgnore: ["**/marketplace/**", staffTests] },
    { name: "staff", testMatch: staffTests, use: { baseURL: staffURL } },
  ],
  webServer: [
    {
      command: "npm exec -w @portal/pages -- vite build --outDir node_modules/.cache/staff-test && npm exec -w @portal/pages -- vite preview --outDir node_modules/.cache/staff-test --host 127.0.0.1 --port 5181 --strictPort",
      env: { NODE_ENV: "production", VITE_DISABLE_PORTAL_LOGIN: "false", VITE_MMOS_LOCAL_EVIDENCE: "true" },
      url: staffURL, reuseExistingServer: false, timeout: 120000,
    },
    { command: "npm run db:migrate:local && npm run dev:worker -- --local --var ENV:development --var ENVIRONMENT:development", url: "http://localhost:8787/health", reuseExistingServer: !process.env.CI, timeout: 60000 },
    { command: "npm run dev:pages", url: "http://localhost:5173/", reuseExistingServer: !process.env.CI, timeout: 60000 },
  ],
});
