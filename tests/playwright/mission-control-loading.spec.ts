import { expect, test } from "./fixtures";

test("Mission Control recovers the registry while the project tracker remains stalled", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.clock.install();

  const registry = "**/api/registries";
  const tracker = (url: URL) => url.pathname === "/api/projects" && url.searchParams.has("conversationId");
  let notifyRegistry!: () => void;
  let notifyTracker!: () => void;
  const registryRequested = new Promise<void>((resolve) => { notifyRegistry = resolve; });
  const trackerRequested = new Promise<void>((resolve) => { notifyTracker = resolve; });
  // Keep both reads pending across the development Strict Mode remount.
  await page.route(registry, () => { notifyRegistry(); });
  await page.route(tracker, () => { notifyTracker(); });
  await page.goto(new URL("/portal/mission-control", baseURL).toString());
  await Promise.all([registryRequested, trackerRequested]);
  await page.clock.fastForward(15_001);

  const timeout = { hasText: "The Portal API did not respond in time." };
  const main = page.getByRole("main");
  const registryError = main.locator(".page-shell > [role=alert]").filter(timeout);
  const trackerError = page.getByRole("region", { name: "MAX-MEDIA projects in this conversation" })
    .getByRole("alert").filter(timeout);
  await expect(registryError).toHaveCount(1);
  await expect(registryError).toBeVisible();
  await expect(trackerError).toBeVisible();

  await page.unroute(registry);
  const recovery = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/registries" && response.request().method() === "GET");
  await registryError.getByRole("button", { name: "Try again" }).click();
  expect((await recovery).status()).toBe(200);
  await expect(main.getByText(/Registry version/)).toBeVisible();
  await expect(registryError).toHaveCount(0);
  await expect(trackerError).toBeVisible();
});
