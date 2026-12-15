import { test, expect } from "../fixtures";

test("keyboard navigation follows board orientation; replay, demo and opening studies preserve the live game", async ({
  page,
  baseURL,
}) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.getByRole("button", { name: "2D", exact: true }).click();
  const board = page.getByRole("group", { name: "Chess board", exact: true });
  const meter = page.locator(".validation-doctrine dl");
  const start = await meter.innerText();
  await expect(board.locator('button[tabindex="0"]')).toHaveCount(1);
  await board.getByLabel("e2 white p").press("Enter");
  await expect(board.getByLabel("e4 empty")).toHaveAccessibleDescription(
    "Legal destination",
  );
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(board.getByLabel("e4 empty")).toBeFocused();
  await page.keyboard.press("Space");
  await expect.poll(() => meter.innerText()).not.toBe(start);
  await page.getByRole("button", { name: /Flip board/ }).click();
  await board.getByLabel("e7 black p").press("ArrowUp");
  await expect(board.getByLabel("e6 empty")).toBeFocused();
  await page.getByText("Replay from start").click();
  expect(await meter.innerText()).toEqual(start);
  await expect(board.getByLabel("e2 white p")).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page.getByRole("button", { name: "Tiger vs Monkey" }).click();
  await page.getByText("Analyze this position").click();
  await expect(
    page.getByRole("button", { name: "Arena match" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByText("Open scaffold as a study").click();
  await expect(
    page.getByRole("region", { name: "Chess game", exact: true }),
  ).toBeFocused();
  await expect(page.getByText("Resume original game")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await expect(board.getByLabel("e4 white p")).toBeVisible();
  await expect(page.locator(".chess-move-list button")).toHaveCount(1);
});

test("FEN underpromotion, capture, renderer retry and undo on a narrow fallback board", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const old = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof old>
    ) {
      return args[0] === "webgl2" ? null : old.apply(this, args);
    } as typeof old;
  });
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.getByText("Import a game or position").click();
  await page.getByLabel("Record type").selectOption("FEN");
  await page.getByLabel("Arena record").fill("1r5k/P7/8/8/8/8/8/7K w - - 0 37");
  await page.getByText("Open study", { exact: true }).click();
  await page.getByLabel("Promote pawns to").selectOption("n");
  const board = page.getByRole("group", { name: "Fallback chess board" });
  await board.getByLabel("a7 white p").press("Enter");
  await expect(board.getByLabel("b8 black r")).toHaveAccessibleDescription(
    "rook. Legal capture",
  );
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(board.getByLabel("b8 white n")).toBeVisible();
  await expect(page.locator(".chess-move-list")).toContainText("axb8=N");
  await page.getByText("Retry 3D").click();
  await expect(page.getByText(/3D is still unavailable/)).toBeAttached();
  await expect(board.getByLabel("b8 white n")).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(board.getByLabel("a7 white p")).toBeVisible();
  await expect(board.getByLabel("b8 black r")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("the Arena owns the active canvas and survives a trip through the Marketplace world", async ({
  page,
  baseURL,
}) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  const world = page.locator(".world-canvas");
  await expect(world).toHaveAttribute("inert", "");
  await expect(world.locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await page.getByLabel("e2 white p").click();
  await page.getByLabel("e4 empty").click();
  await page.getByRole("button", { name: "Explore 3D world" }).click();
  await expect(world).not.toHaveAttribute("inert", "");
  await expect(
    page.getByRole("navigation", { name: "Explore world destinations" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Return to page" }).click();
  await expect(world).toHaveAttribute("inert", "");
  await expect(page.getByLabel("e4 white p")).toBeVisible();
});

test("arrow keys inspect the pressure map and the existing HUD without moving the Arena", async ({
  page,
  baseURL,
}) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  const map = page.getByRole("group", { name: "Pressure change by square" });
  const cursor = map.locator('button[tabindex="0"]');
  await cursor.press("ArrowRight");
  await expect(cursor).toHaveAccessibleName(/^f4:/);
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: /Share with Spatial HUD/ }).click();
  const hud = await opened;
  try {
    const board = hud.getByRole("group", {
      name: "Inspect shared chess position",
    });
    await board.getByLabel("e2 white p").press("ArrowUp");
    await expect(board.getByLabel("e3 empty")).toBeFocused();
    await hud.keyboard.press("Enter");
    await expect(hud.getByText(/Inspect e3 · Legal/)).toBeVisible();
    await expect(page.locator(".chess-move-list")).toContainText(
      "Moves will appear here",
    );
    await page.getByRole("button", { name: "Stop sharing" }).click();
    await expect(board).toHaveCount(0);
  } finally {
    await hud.close();
  }
});
