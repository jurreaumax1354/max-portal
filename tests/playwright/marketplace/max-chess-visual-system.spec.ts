import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../fixtures";

const draftKey = "max-draft-v1:marketplace-tab:chess-game-pgn";
const boardName = "Interactive 3D tournament chess board";

async function noWebGL(page: Page) {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof get>) {
      return args[0] === "webgl2" ? null : get.apply(this, args);
    } as typeof get;
  });
}

async function software(scope: Locator) {
  await scope.getByRole("button", { name: "Play in software 3D" }).click();
  const board = scope.getByRole("group", { name: boardName });
  await expect(board.locator("canvas")).toBeVisible();
  return board;
}

function pixels(canvas: Locator) {
  return canvas.evaluate(el => {
    const c = el as HTMLCanvasElement;
    const context = c.getContext("2d");
    if (!context || !c.width || !c.height) return "";
    const { data } = context.getImageData(0, 0, c.width, c.height);
    let fingerprint = 0;
    for (let i = 0; i < data.length; i += 92) {
      fingerprint = Math.imul(fingerprint ^ data[i] ^ (data[i + 1] << 8) ^ (data[i + 2] << 16), 31);
    }
    return String(fingerprint);
  });
}

test("one software canvas renders five collections, four environments and three selectable finishes", async ({ page, baseURL }, info) => {
  test.setTimeout(65_000);
  await page.setViewportSize({ width: 1366, height: 900 });
  await noWebGL(page);
  await page.goto(new URL("/max-chess", baseURL).href);
  const arena = page.getByRole("region", { name: "Chess game" });
  const board = await software(arena);
  const canvas = board.locator("canvas");
  const sameCanvas = await canvas.elementHandle();
  const collection = arena.getByLabel("Piece collection");
  const environment = arena.getByRole("combobox", { name: "Environment", exact: true });
  const finish = arena.getByLabel("Board finish");
  const draft = () => page.evaluate(key => sessionStorage.getItem(key), draftKey);
  const before = await draft();
  const views = new Set<string>();
  const switchTimes: number[] = [];
  const testSwitch = async (control: Locator, id: string) => {
    const prior = await pixels(canvas);
    const start = performance.now();
    await control.selectOption(id);
    await expect.poll(() => pixels(canvas)).not.toBe(prior);
    switchTimes.push(performance.now() - start);
    return pixels(canvas);
  };
  await expect.poll(() => pixels(canvas)).not.toMatch(/^(0|)$/);
  views.add(await pixels(canvas));
  await canvas.screenshot({ path: info.outputPath("collection-obsidian.png") });
  for (const id of ["gold", "walnut", "titanium", "royal"]) {
    views.add(await testSwitch(collection, id));
    await canvas.screenshot({ path: info.outputPath(`collection-${id}.png`) });
  }
  expect(views.size).toBe(5);
  const environments = new Set([await pixels(canvas)]);
  for (const id of ["chamber", "infinity", "simulation"]) {
    environments.add(await testSwitch(environment, id));
    await canvas.screenshot({ path: info.outputPath(`environment-${id}.png`) });
  }
  expect(environments.size).toBe(4);
  for (const id of ["wood", "marble", "graphite"]) await testSwitch(finish, id);
  expect(await draft()).toBe(before);
  expect(await sameCanvas!.evaluate(el => el.isConnected)).toBe(true);
  const resolution = await canvas.evaluate(el => {
    const c = el as HTMLCanvasElement;
    return [c.width, c.height];
  });
  expect(Math.max(...resolution)).toBeLessThanOrEqual(880);
  await info.attach("software-appearance-observation.json", {
    contentType: "application/json",
    body: JSON.stringify({ resolution, observedSwitchMs: switchTimes.map(Math.round) }),
  });

  const view = await pixels(canvas);
  await arena.getByRole("button", { name: "Rotate board right" }).click();
  await expect.poll(() => pixels(canvas)).not.toBe(view);
  await arena.getByRole("button", { name: "Reset 3D board view" }).click();
  await board.focus();
  for (const key of ["Enter", "ArrowUp", "ArrowUp", "Enter"]) await page.keyboard.press(key);
  await expect(arena.getByRole("group", { name: "Move history" })).toContainText("e4");
  await expect(canvas).toHaveAttribute("data-move-frame", /"square":"e4"/);

  await arena.getByRole("button", { name: "2D", exact: true }).click();
  await expect(arena.getByLabel("e4 white p")).toBeVisible();
  await arena.getByRole("button", { name: "3D", exact: true }).click();
  await software(arena);
  await expect(collection).toHaveValue("royal");
  await expect(environment).toHaveValue("simulation");
});

test("a phone-sized Battle Studio keeps its visual choices and never writes the Arena draft", async ({ page, baseURL }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await noWebGL(page);
  await page.goto(new URL("/max-chess", baseURL).href);
  const arena = page.getByRole("region", { name: "Chess game" });
  await arena.getByRole("button", { name: "2D", exact: true }).click();
  await arena.getByLabel("e2 white p").click();
  await arena.getByLabel("e4 empty").click();
  const draft = () => page.evaluate(key => sessionStorage.getItem(key), draftKey);
  await expect.poll(draft).toContain("e4");
  const before = await draft();

  const studio = page.getByRole("region", { name: "MAX-CHESS Battle Studio" });
  await studio.getByRole("button", { name: "Tiger vs Monkey" }).click();
  await studio.getByRole("button", { name: "Open 3D replay board" }).click();
  const replay = studio.getByRole("region", { name: "Read-only replay board" });
  let board = await software(replay);
  await replay.getByLabel("Piece collection").selectOption("titanium");
  await replay.getByRole("combobox", { name: "Environment", exact: true }).selectOption("infinity");
  await studio.getByRole("button", { name: "Next move", exact: true }).click();
  await expect(board.locator("canvas")).toHaveAttribute("data-move-frame", /"square":"e4"/);
  await board.press("Enter");
  await expect(replay).toContainText("1 / 9 · e4");
  expect(await replay.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(board.locator("canvas")).toHaveAttribute("data-move-frame", /"progress":1,/);
  await replay.screenshot({ path: info.outputPath("mobile-replay.png") });
  await studio.getByRole("button", { name: "Hide replay board" }).click();
  await studio.getByRole("button", { name: "Open 3D replay board" }).click();
  board = await software(replay);
  await expect(replay.getByLabel("Piece collection")).toHaveValue("titanium");
  await expect(replay.getByRole("combobox", { name: "Environment", exact: true })).toHaveValue("infinity");
  await expect(board.locator("canvas")).toBeVisible();
  expect(await draft()).toBe(before);
});

test("Portal inspection uses the same local renderer without offering live move actions", async ({ page }, info) => {
  await noWebGL(page);
  // Isolate the unrelated sidebar fetch, as the existing local staff regressions do.
  await page.route("**/api/bemax/conversations", route => route.request().method() === "GET"
    ? route.fulfill({ json: [] }) : route.continue());
  await page.goto("http://localhost:5173/portal/domains/max-chess");
  const inspection = page.getByRole("region", { name: "Staff match inspection" });
  await inspection.getByRole("button", { name: "Open 3D replay board" }).click();
  const replay = inspection.getByRole("region", { name: "Read-only replay board" });
  const board = await software(replay);
  await replay.getByLabel("Piece collection").selectOption("gold");
  await replay.getByRole("combobox", { name: "Environment", exact: true }).selectOption("chamber");
  await inspection.getByRole("button", { name: "Next move", exact: true }).click();
  await board.press("Enter");
  await expect(replay).toContainText("1 / 9 · e4");
  await expect(board.locator("canvas")).toHaveAttribute("data-move-frame", /"progress":1,/);
  await expect(inspection.getByRole("button", { name: "Play computer" })).toHaveCount(0);
  await replay.screenshot({ path: info.outputPath("portal-replay.png") });
});

test("native WebGL2 uses the same canvas when changing collection and environment", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  test.skip(!await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2")), "Shared Chromium exposes no native WebGL2 context");
  const arena = page.getByRole("region", { name: "Chess game" });
  const canvas = arena.getByRole("group", { name: boardName }).locator("canvas");
  const handle = await canvas.elementHandle();
  await arena.getByLabel("Piece collection").selectOption("royal");
  await arena.getByRole("combobox", { name: "Environment", exact: true }).selectOption("simulation");
  expect(await handle!.evaluate(el => el.isConnected && !!(el as HTMLCanvasElement).getContext("webgl2") &&
    !(el as HTMLCanvasElement).getContext("webgl2")!.isContextLost())).toBe(true);
});

test("software 3D plays castling and capture-underpromotion with the new models", async ({ page, baseURL }) => {
  await noWebGL(page);
  await page.goto(new URL("/max-chess", baseURL).href);
  const arena = page.getByRole("region", { name: "Chess game" });

  async function setPosition(fen: string) {
    await page.evaluate(({ key, fen }) => sessionStorage.setItem(key, JSON.stringify(`[SetUp "1"]\n[FEN "${fen}"]\n\n*`)), { key: draftKey, fen });
    await page.reload();
    const board = await software(arena);
    await arena.getByLabel("Piece collection").selectOption("walnut");
    return board;
  }

  let board = await setPosition("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  await board.focus();
  for (const key of ["ArrowDown", "Enter", "ArrowRight", "ArrowRight", "Enter"]) await page.keyboard.press(key);
  await expect(arena.getByRole("group", { name: "Move history" })).toContainText("O-O");
  await expect.poll(async () => {
    const frame = await board.locator("canvas").getAttribute("data-move-frame");
    return frame && JSON.parse(frame);
  }).toMatchObject({ progress: 1, squares: expect.arrayContaining(["f1", "g1"]) });
  await arena.getByRole("button", { name: "2D", exact: true }).click();
  await expect(arena.getByLabel("f1 white r")).toBeVisible();

  board = await setPosition("1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1");
  await arena.getByLabel("Promote pawns to").selectOption("n");
  await board.focus();
  for (const key of [...Array(4).fill("ArrowLeft"), ...Array(5).fill("ArrowUp"), "Enter", "ArrowRight", "ArrowUp", "Enter"]) {
    await page.keyboard.press(key);
  }
  await expect(arena.getByRole("group", { name: "Move history" })).toContainText("axb8=N");
  await expect(board.locator("canvas")).toHaveAttribute("data-move-frame", /"progress":1,"square":"b8"/);
  await arena.getByRole("button", { name: "2D", exact: true }).click();
  await expect(arena.getByLabel("b8 white n")).toBeVisible();
});
