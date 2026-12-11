import { expect, test } from "./fixtures";

test("Mission Control can recover when the registry request stalls", async ({ page, baseURL }) => {
  await page.clock.install();
  let notifyRequest!: () => void;
  const requested = new Promise<void>((resolve) => { notifyRequest = resolve; });
  const path = "**/api/registries";
  // Stall the read across the development Strict Mode remount. Retry uses the local Worker.
  await page.route(path, () => { notifyRequest(); });
  await page.goto(new URL("/portal/mission-control", baseURL).toString());
  await requested;
  await page.clock.fastForward(15_001);

  const error = page.getByRole("alert").filter({ hasText: "The Portal API did not respond in time." });
  await expect(error).toBeVisible();
  await page.unroute(path);
  await error.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(/Registry version/)).toBeVisible();
  await expect(error).toHaveCount(0);
});
