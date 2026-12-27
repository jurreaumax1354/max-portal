import { expect, test } from "../fixtures";

const draftKey = "max-draft-v1:marketplace-tab:chess-game-pgn";

test("software 3D plays by keyboard and transfers focus to 2D after renderer loss", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof get>) {
      return args[0] === "webgl2" ? null : get.apply(this, args);
    } as typeof get;
  });
  await page.goto(new URL("/max-chess", baseURL).href);
  const software = page.getByRole("button", { name: "Play in software 3D" });
  await software.focus();
  await page.keyboard.press("Enter");
  const board = page.getByRole("group", { name: "Interactive 3D tournament chess board" });
  await expect(board).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Selected e2. Legal moves: e3, e4/)).toHaveCount(1);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("group", { name: "Move history" })).toContainText("e4");

  // Exercise the shared fallback listener; this is not a GPU context loss test.
  await board.locator("canvas").evaluate(canvas => {
    canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  });
  const fallback = page.getByRole("group", { name: "Fallback chess board" });
  await expect(fallback.locator('button[tabindex="0"]')).toBeFocused();
  await expect(fallback.getByLabel("e4 white p")).toBeVisible();
});

for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }]) {
  test(`emulated touch plays two plies at ${viewport.width}×${viewport.height}`, async ({ page, context, baseURL }) => {
    await page.setViewportSize(viewport);
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    await page.goto(new URL("/max-chess", baseURL).href);
    await page.getByRole("button", { name: "2D", exact: true }).click();
    const board = page.getByRole("group", { name: "Chess board", exact: true });
    await expect(board).toBeVisible();
    const bounds = (await board.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
    for (const square of ["e2 white p", "e4 empty", "e7 black p", "e5 empty"]) {
      const target = page.getByLabel(square, { exact: true });
      await target.scrollIntoViewIfNeeded();
      const box = (await target.boundingBox())!;
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
      });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    await expect(page.getByRole("group", { name: "Move history" }).getByRole("button")).toHaveText(["1. e4", "e5"]);
  });
}

test("rematch archive starts at ply zero without writing to the active draft", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.getByRole("button", { name: "2D", exact: true }).click();
  for (const square of ["f2 white p", "f3 empty", "e7 black p", "e5 empty", "g2 white p", "g4 empty", "d8 black q", "h4 empty"]) {
    await page.getByLabel(square, { exact: true }).click();
  }
  await expect(page.getByText(/Checkmate/).first()).toBeVisible();
  await page.getByRole("button", { name: "Rematch", exact: true }).click();
  await expect(page.getByRole("group", { name: "Move history" })).toContainText("Moves will appear here.");
  const readDraft = () => page.evaluate(key => sessionStorage.getItem(key), draftKey);
  const originalDraft = await readDraft();
  await page.getByRole("link", { name: "Recent games", exact: true }).click();
  await page.getByText("Recent games · this tab", { exact: true }).click();
  await page.getByRole("button", { name: "1 · Two players · 0-1", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Replay · 0 / 4" })).toBeVisible();
  await expect(page.getByLabel("f2 white p", { exact: true })).toBeVisible();
  await page.getByRole("group", { name: "Move history" }).getByRole("button", { name: "Qh4#" }).click();
  await expect(page.getByRole("heading", { name: "Replay · 4 / 4" })).toBeVisible();
  expect(await readDraft()).toBe(originalDraft);

  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Resume original game" }).click();
  await expect(page.getByRole("group", { name: "Move history" })).toContainText("Moves will appear here.");
  expect(await readDraft()).toBe(originalDraft);
});
