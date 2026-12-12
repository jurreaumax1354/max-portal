import { chromium, test as base, expect } from "@playwright/test";

// Local agent runs may attach to the Preview browser; CI uses Playwright's isolated browser.
export const test = process.env.PLAYWRIGHT_SHARED_CDP ? base.extend({
  browser: [async ({}, use) => {
    const browser = await chromium.connectOverCDP(process.env.PLAYWRIGHT_SHARED_CDP!);
    await use(browser);
  }, { scope: "worker" }],
  context: async ({ browser }, use) => {
    const context = browser.contexts()[0];
    if (!context) throw new Error("The shared Preview browser has no default context");
    await use(context);
  },
  page: async ({ context }, use) => {
    const page = await context.newPage();
    try { await use(page); }
    finally { await page.close(); }
  },
}) : base;
export { expect };
