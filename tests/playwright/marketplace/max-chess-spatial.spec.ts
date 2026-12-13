import { expect, test } from "../fixtures";

test("shares only the displayed position and ends inspection on mode exit", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.getByRole("button", { name: "2D", exact: true }).click();
  const popup = page.waitForEvent("popup");
  await page.getByRole("button", { name: /Share with Spatial HUD/ }).click();
  const hud = await popup;
  try {
    await hud.setViewportSize({ width: 390, height: 844 });
    const board = hud.getByRole("group", { name: "Inspect shared chess position" });
    await expect(board.getByRole("button")).toHaveCount(64);
    expect(await hud.locator(".with-position").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.getByLabel("e2 white p").click();
    await expect(hud.getByText(/Arena e2 · Legal: e3, e4/)).toBeVisible();
    await board.getByLabel("d2 white p").click();
    await board.getByLabel("d4 empty").click();
    await expect(page.getByLabel("e2 white p")).toHaveAttribute("aria-pressed", "true");
    await page.getByLabel("e4 empty").click();
    await expect(board.getByLabel("e4 white p")).toBeVisible();
    await page.getByText("Replay from start").click();
    await expect(board.getByLabel("e2 white p")).toBeVisible();
    await hud.getByRole("button", { name: /PATH-B Sector/ }).click();
    await expect(board).toHaveCount(0);
    await expect(page.getByText("Sharing ended.")).toBeVisible();
    await page.getByText("Return to live board").click();
    await expect(page.getByLabel("e4 white p")).toBeVisible();
  } finally { await hud.close(); }
});

test("promotes and recovers an imported position when WebGL is unavailable", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.evaluate(() => sessionStorage.setItem("max-draft-v1:marketplace-tab:chess-game-pgn",
    JSON.stringify('[SetUp "1"]\n[FEN "4k3/P7/8/8/8/8/8/4K3 w - - 0 1"]\n\n*')));
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof get>) {
      return args[0] === "webgl2" ? null : get.apply(this, args);
    } as typeof get;
  });
  await page.reload();
  await expect(page.getByText(/2D fallback/)).toBeVisible();
  await page.getByLabel("a7 white p").click();
  await page.getByLabel("a8 empty").click();
  await expect(page.locator(".chess-move-list")).toContainText("a8=Q+");
  await page.reload();
  await expect(page.getByLabel("a8 white q")).toBeVisible();
  await page.getByText("Undo", { exact: true }).click();
  await expect(page.getByLabel("a7 white p")).toBeVisible();
});

test("native WebGL2 canvas accepts piece and target hits without replacing the renderer", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  const available = await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"));
  test.skip(!available, "WebGL2 unavailable; fallback cannot verify native rendering");
  const canvas = page.locator(".chess-scene canvas");
  await expect(canvas).toBeVisible();
  const original = await canvas.elementHandle();
  expect(await canvas.evaluate(el => !!(el as HTMLCanvasElement).getContext("webgl2"))).toBe(true);
  const size = (await canvas.boundingBox())!.width;
  for (const y of [.60, .525]) await canvas.click({ position: { x: size * .545, y: size * y } });
  await expect(page.locator(".chess-move-list")).toContainText("e4");
  expect(await original!.evaluate(el => el.isConnected)).toBe(true);
  await canvas.evaluate(el => (el as HTMLCanvasElement).getContext("webgl2")!.getExtension("WEBGL_lose_context")?.loseContext());
  await expect(page.getByLabel("e4 white p")).toBeVisible();
});
