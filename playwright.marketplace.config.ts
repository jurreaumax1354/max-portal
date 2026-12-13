import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/playwright/marketplace",
  workers: 1,
  timeout: 30000,
  use: { baseURL: "http://localhost:5174", browserName: "chromium", trace: "retain-on-failure" },
  webServer: [
    { command: "npm run dev:marketplace", url: "http://localhost:5174/", reuseExistingServer: !process.env.CI, timeout: 60000 },
    { command: "npm run dev:pages", url: "http://localhost:5173/hud", reuseExistingServer: !process.env.CI, timeout: 60000 },
  ],
});
