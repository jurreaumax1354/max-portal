import { expect, test } from "../fixtures";

test("accessible world journey, illegal chess move, garden and history", async ({ page, baseURL }) => {
  const requests: string[] = [];
  page.on("request", request => requests.push(request.url()));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    // Force both Three.js and app capability checks down the real fallback path.
    HTMLCanvasElement.prototype.getContext = function(type: string, ...args: unknown[]) {
      if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") return null;
      return (original as Function).call(this, type, ...args);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto(new URL("/world", baseURL).href);
  const directory = page.getByRole("navigation", { name: "World destinations" });
  await expect(directory).toBeVisible();
  await page.getByRole("button", { name: "Enter 3D plaza" }).click();
  await expect(page.getByText("3D is unavailable. Choose a destination from the list.")).toBeVisible();
  await directory.getByRole("button", { name: /MAX-CHESS/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/world\/chess$/);
  await expect(page.getByRole("group", { name: "2D fallback" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share with Spatial HUD ↗" })).toHaveCount(0);
  const board = page.getByRole("group", { name: "2D fallback" });
  await board.getByRole("button", { name: "e2 white p" }).click();
  await board.getByRole("button", { name: "e5 empty" }).click();
  await expect(page.locator(".chess-move-list")).not.toContainText("e5");
  await expect(board.getByRole("button", { name: "e2 white p" })).toBeVisible();
  await board.getByRole("button", { name: "e2 white p" }).click();
  await board.getByRole("button", { name: "e4 empty" }).click();
  await expect(page.locator(".chess-move-list")).toContainText("e4");
  await page.getByRole("button", { name: "← Return to world" }).click();
  await expect(directory.getByRole("button", { name: /MAX-CHESS/ })).toBeFocused();
  await directory.getByRole("button", { name: /Signal Garden/ }).click();
  await expect(page.getByRole("heading", { name: "Signal Garden", exact: true })).toBeVisible();
  await expect(page.getByText("3D is unavailable. Use the garden controls below.")).toBeVisible();
  for (const color of ["Amber", "Mint", "Violet"]) await page.getByRole("button", { name: `${color} beacon: off` }).click();
  await expect(page.getByText("The garden circuit is complete.")).toBeVisible();
  await page.getByRole("button", { name: "East path" }).click();
  await expect(page.getByRole("button", { name: "East path" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "← Return to world" }).click();
  await expect(directory.getByRole("button", { name: /Signal Garden/ })).toBeFocused();
  await page.goBack();
  await expect(page.getByText("The garden circuit is complete.")).toBeVisible();
  await expect(page.getByRole("button", { name: "East path" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "← Return to world" }).click();
  await directory.getByRole("button", { name: /MAX-CHESS/ }).click();
  await expect(page.locator(".chess-move-list")).toContainText("e4");
  expect(requests.filter(url => /portal-os1\.pages\.dev|\/api\/|\/portal\//i.test(url))).toEqual([]);
});

test("direct world links work and no three renderer loads before entry", async ({ page, baseURL }) => {
  const loaded: string[] = [];
  page.on("request", request => loaded.push(request.url()));
  await page.goto(new URL("/world", baseURL).href);
  await expect(page.getByRole("navigation", { name: "World destinations" })).toBeVisible();
  expect(loaded.filter(url => /three\/(build|examples)|WorldPlaza|SignalGarden|three-(core|webgl)/i.test(url))).toEqual([]);
  await page.goto(new URL("/world/signal-garden", baseURL).href);
  await expect(page.getByRole("button", { name: "Show 3D garden" })).toBeVisible();
  await page.getByRole("button", { name: "Mint beacon: off" }).click();
  await expect(page.getByText("1 of 3 beacons lit.")).toBeVisible();
  await page.getByRole("button", { name: "← Return to world" }).click();
  await expect(page).toHaveURL(/\/world$/);
});

test("narrow reduced-motion directory and garden remain operable without WebGL", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type: string, ...args: unknown[]) {
      if (type === "webgl" || type === "webgl2" || type === "experimental-webgl") return null;
      return (original as Function).call(this, type, ...args);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto(new URL("/world", baseURL).href);
  await expect(page.getByRole("navigation", { name: "World destinations" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: /Signal Garden/ }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Show 3D garden" }).click();
  await expect(page.getByText("3D is unavailable. Use the garden controls below.")).toBeVisible();
  await page.getByRole("button", { name: "Mint beacon: off" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Mint beacon: on" })).toBeFocused();
  await page.getByRole("button", { name: "← Return to world" }).click();
  await expect(page.getByRole("button", { name: /Signal Garden/ })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("garden scene module failure retains controls and permits another district", async ({ page, baseURL }) => {
  await page.route(/\/SignalGarden(?:[.-]|\.tsx)/, route => route.abort());
  await page.goto(new URL("/world/signal-garden", baseURL).href);
  await page.getByRole("button", { name: "Show 3D garden" }).click();
  await expect(page.getByText("The garden scene could not load. Use the garden controls below.")).toBeVisible();
  await page.getByRole("button", { name: "Mint beacon: off" }).click();
  await expect(page.getByText("1 of 3 beacons lit.")).toBeVisible();
  await page.getByRole("button", { name: "← Return to world" }).click();
  await expect(page.getByRole("button", { name: /Signal Garden Light/ })).toBeFocused();
  await page.getByRole("button", { name: /MAX-CHESS Play/ }).click();
  await expect(page.locator(".chess-move-list")).toBeVisible();
});
