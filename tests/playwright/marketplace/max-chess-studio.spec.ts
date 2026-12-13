import { expect, test } from "../fixtures";

test("inspects the battle timeline and flagship without replacing the Arena game", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.getByRole("button", { name: "2D", exact: true }).click();
  const board = page.getByRole("group", { name: "Chess board", exact: true });
  await board.getByLabel("e2 white p").click();
  await board.getByLabel("e4 empty").click();
  await expect(board.getByLabel("e4 white p")).toHaveClass(/trail/);
  const studio = page.getByRole("region", { name: "MAX-CHESS Battle Studio" });
  await studio.getByRole("button", { name: "Previous move" }).click();
  await expect(board.getByLabel("e2 white p")).toBeVisible();
  await expect(studio.getByText("No pressure change.", { exact: true })).toBeVisible();
  await studio.getByRole("button", { name: "Next move" }).click();
  await expect(studio.getByText(/Ply 1: e4 · e2 → e4/)).toBeVisible();
  await studio.getByRole("button", { name: "Tiger vs Monkey" }).click();
  await expect(studio.getByRole("heading", { name: "Drunkin Tiger vs Proud Monkey" })).toBeVisible();
  await studio.getByRole("button", { name: "Play sequence" }).click();
  await expect(studio.getByText(/Ply 1: e4 · e2 → e4/)).toBeVisible();
  await studio.getByRole("button", { name: "Pause sequence" }).click();
  await studio.getByRole("group", { name: "Captures and checks" }).getByRole("button", { name: "3 · exd5" }).click();
  await expect(studio.getByText(/Ply 3: exd5 .* Capture/)).toBeVisible();
  await studio.getByLabel("Compare another lens").selectOption({ label: "Proud Monkey" });
  await expect(studio.getByText(/Track repeated knight moves/)).toBeVisible();
  await page.getByRole("button", { name: "Return to live board" }).click();
  await expect(board.getByLabel("e4 white p")).toBeVisible();
});

test("derives HUD pressure changes from the shared move and clears them at replay start", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.getByRole("button", { name: "2D", exact: true }).click();
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: /Share with Spatial HUD/ }).click();
  const hud = await opened;
  try {
    await expect(hud.getByRole("group", { name: "Inspect shared chess position" })).toBeVisible();
    await page.getByLabel("e2 white p").click();
    await page.getByLabel("e4 empty").click();
    await expect(hud.getByText(/Pressure change · .*d5 \+1\.40/)).toBeVisible();
    await page.getByRole("button", { name: "Previous move" }).click();
    await expect(hud.getByText(/READ ONLY/)).toContainText("REPLAY");
    await expect(hud.getByText(/Pressure change ·/)).toHaveCount(0);
  } finally {
    await hud.close();
  }
});
