import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base } from "./fixtures";

// Vite development mode always signs in a Governor. Exercise the actual staff
// login screen with a private lab build, never replacing the deployable dist.
export const test = base.extend<{}, { staffBuild: string }>({
  staffBuild: [async ({}, use) => {
    const dir = mkdtempSync(join(tmpdir(), "portal-staff-"));
    try {
      execFileSync(process.execPath, [
        "node_modules/vite/bin/vite.js", "build", "apps/pages", "--outDir", dir,
      ], {
        env: {
          ...process.env,
          VITE_DISABLE_PORTAL_LOGIN: "false",
          VITE_API_URL: "",
          VITE_MMOS_LOCAL_EVIDENCE: "true",
          VITE_BEEMAX_WP003: "false",
        },
      });
      await use(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, { scope: "worker" }],
  page: async ({ page, staffBuild, baseURL }, use) => {
    const origin = new URL(baseURL!).origin;
    await page.route(url => url.origin === origin && url.pathname.startsWith("/portal/"),
      route => route.fulfill({ path: join(staffBuild, "index.html") }));
    await page.route(url => url.origin === origin && /^\/assets\/[\w.-]+$/.test(url.pathname),
      route => route.fulfill({ path: join(staffBuild, new URL(route.request().url()).pathname) }));
    await use(page);
  },
});
export { expect } from "./fixtures";
