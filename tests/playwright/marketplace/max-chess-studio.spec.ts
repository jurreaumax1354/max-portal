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
    await expect(hud.getByText(/Role hypothesis · e2: .* → e4:/)).toBeVisible();
    await page.getByRole("button", { name: "Previous move" }).click();
    await expect(hud.getByText(/READ ONLY/)).toContainText("REPLAY");
    await expect(hud.getByText(/Pressure change ·/)).toHaveCount(0);
    await expect(hud.getByText(/Role hypothesis/)).toHaveCount(0);
  } finally {
    await hud.close();
  }
});

test("compares imported games on mobile and replays evidence outside the Arena", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.getByRole("button", { name: "2D", exact: true }).click();
  const board = page.getByRole("group", { name: "Chess board", exact: true });
  await board.getByLabel("d2 white p").click();
  await board.getByLabel("d4 empty").click();
  const arena = () => page.evaluate(() => sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn"));
  const saved = await arena();
  expect(saved).toContain("d4");
  for (const pgn of ['[Black "North"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 *', '1. e4 e5 2. Bc4 Nc6 3. Nf3 *']) {
    await page.getByLabel("PGN text").fill(pgn);
    await page.getByLabel("Player under review", { exact: true }).selectOption("w");
    await page.getByRole("button", { name: /Add to review/ }).click();
  }
  await page.getByRole("button", { name: "Explore development" }).click();
  const panel = page.getByRole("region", { name: "Player development" });
  await expect(panel).toContainText("Insufficient evidence");
  await expect(panel).not.toContainText("North");
  await panel.getByLabel(/Show PGN opponents/).check();
  await expect(panel).toContainText("North");
  await panel.getByLabel("Inspect signal").selectOption({ label: "Attacker" });
  await panel.getByLabel("Filter signals by moving piece").selectOption("n");
  await expect(panel.getByText(/1\/1 matches/).first()).toBeVisible();
  const same = panel.locator("details").filter({ hasText: "Same position" });
  await same.locator("summary").click();
  await same.getByRole("button", { name: "G2 · 2. Bc4" }).click();
  const replay = panel.getByRole("region", { name: "Review replay" });
  await expect(replay).toContainText("Ply 3: Bc4");
  await replay.getByRole("button", { name: "Next move" }).click();
  await expect(replay).toContainText("Ply 4: Nc6");
  await replay.getByRole("button", { name: /Explore Piece Careers/ }).click();
  await replay.getByLabel("Track a piece").selectOption("wb@f1");
  await replay.getByRole("button", {name: /Ply 3 Bc4, change/}).click();
  await expect(replay).toContainText("Ply 3: Bc4");
  await expect(replay).toContainText("White Bishop · f1");
  await expect(replay).toContainText("Insufficient turns");
  await expect(board.getByLabel("d4 white p")).toBeVisible();
  expect(await arena()).toBe(saved);
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("keeps repetition draws consistent and stops autoplay on a manual history choice", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  const pgn = "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2";
  const key = "max-draft-v1:marketplace-tab:chess-game-pgn";
  await page.evaluate(([name, value]) => sessionStorage.setItem(name, JSON.stringify(value)), [key, pgn]);
  await page.reload();
  const studio = page.getByRole("region", { name: "MAX-CHESS Battle Studio" });
  await expect(page.locator(".chess-board-bottom")).toContainText("Draw");
  await expect(studio).toContainText(/Ply 8: Ng8 .*Draw/);
  await studio.getByRole("button", { name: "Play sequence" }).click();
  await expect(studio.getByRole("button", { name: "Pause sequence" })).toBeVisible();
  await page.locator(".chess-move-list").getByText("2. Ng1", { exact: true }).click();
  await expect(studio.getByRole("button", { name: "Play sequence" })).toBeVisible();
  await expect(studio).toContainText(/Ply 3: Ng1 .*Black to move/);
  await studio.getByRole("button", { name: /Explore Piece Careers/ }).click();
  await studio.getByLabel("Choose an archetype").selectOption({ label: "Proud Monkey" });
  await studio.getByText("Supporting moves (3)", { exact: true }).click();
  await studio.locator(".battle-timeline").getByRole("button", { name: "4. Ng1", exact: true }).last().click();
  await expect(studio).toContainText("Ply 7: Ng1");
  await page.getByRole("button", { name: "Return to live board" }).click();
  await expect(studio).toContainText(/Ply 8: Ng8 .*Draw/);
  expect(await page.evaluate(name => sessionStorage.getItem(name), key)).toBe(JSON.stringify(pgn));
});
