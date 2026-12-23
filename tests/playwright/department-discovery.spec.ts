import { expect, test } from "./staff-build";

test("department directory remains behind staff sign-in and links implemented workspaces", async ({ page, baseURL }) => {
  let directoryReads = 0;
  const department = (id: string, name: string, description: string) => ({
    id, name, description, status: "Healthy", health: "", kpis: { queued: 0, pendingApprovals: null },
    workload: 0, backlog: 0, completed7d: 0, capacity: null,
    forecasts: { daysToClear: null, method: "" }, recommendations: [], queue: [], outputs: [],
  });
  await page.route("**/api/auth/login", route => route.fulfill({ json: { accessToken: "fixture-staff", refreshToken: "fixture-refresh", sessionId: "fixture", expiresIn: 300 } }));
  await page.route("**/api/session", route => route.fulfill({ json: { id: "test-staff", role: "Read Only" } }));
  await page.route("**/api/departments", route => {
    directoryReads++;
    expect(route.request().headers().authorization).toBe("Bearer fixture-staff");
    return route.fulfill({ json: [department("GOV", "Governance", "Decisions, policy & accountability"), department("GROWTH", "Growth", "Published products & revenue")] });
  });
  await page.route("**/api/departments/*/history", route => route.fulfill({ json: [] }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(new URL("/portal/departments", baseURL).href);
  await expect(page.getByLabel("Access credential")).toBeVisible();
  expect(directoryReads).toBe(0);
  await page.getByLabel("Access credential").fill("synthetic");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search departments" }).fill("revenue");
  await expect(page.getByRole("status").filter({ hasText: "1 department found." })).toBeVisible();
  const growth = page.getByRole("button", { name: /GROWTH.*Growth/ });
  await growth.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/department=GROWTH/);
  const capabilities = page.getByRole("navigation", { name: "Growth capabilities" });
  await expect(capabilities.getByRole("link", { name: "Marketplace analytics and operations" })).toHaveAttribute("href", "/portal/marketplace");
  await expect(capabilities.getByRole("link", { name: "Revenue dashboard" })).toHaveAttribute("href", "/portal/revenue");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.reload();
  await expect(page.getByLabel("Access credential")).toBeVisible();
  await expect(capabilities).toHaveCount(0);
});
