import { test, expect } from "./staff-build";

test("keeps the evidence read private and lets a keyboard user recover from a failed read", async ({ page, baseURL }) => {
  let fail = true;
  const reads: string[] = [];
  await page.route("**/api/**", async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === "/api/auth/login") return route.fulfill({ json: {
      accessToken: "fixture-staff-token", refreshToken: "fixture-refresh", sessionId: "fixture-session", expiresIn: 3600,
    } });
    if (path === "/api/session") return route.fulfill({ json: { id: "governor", role: "Governor" } });
    if (path !== "/api/marketplace/financial-evidence") return route.fulfill({ status: 503, json: {} });
    reads.push(req.method());
    return fail ? route.fulfill({ status: 503, json: {} }) : route.fulfill({
      json: { checkpoint: { seq: 7, digest: "a".repeat(64) }, orders: [], events: [], duties: [] },
    });
  });
  await page.goto(new URL("/portal/marketplace", baseURL).href);
  await expect(page.getByRole("button", { name: "Inspect financial evidence" })).toHaveCount(0);
  expect(reads).toEqual([]);
  await page.getByLabel("Access credential").fill("fixture");
  await page.getByRole("button", { name: "Sign in", exact: true }).press("Enter");
  const open = page.getByRole("button", { name: "Inspect financial evidence" });
  await open.press("Enter");
  await expect(page.getByText("Evidence unavailable. No financial position confirmed.")).toBeVisible();
  await expect(page.getByText(/Recovery checkpoint/)).toHaveCount(0);
  fail = false;
  const retry = page.getByRole("button", { name: "Retry evidence read" });
  await retry.press("Enter");
  await expect(page.getByText(/Recovery checkpoint 7/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh evidence" })).toBeFocused();
  expect(reads.every(method => method === "GET")).toBe(true);
});
