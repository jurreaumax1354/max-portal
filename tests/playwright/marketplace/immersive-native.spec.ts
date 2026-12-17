import { expect, test } from "../fixtures";

test("WebGL2 renders a complete plaza, chess and garden journey", async ({ page, baseURL }, testInfo) => {
  test.skip(process.env.REQUIRE_WEBGL2 !== "1", "Run with REQUIRE_WEBGL2=1 on a WebGL2-capable browser");
  await page.goto(new URL("/world", baseURL).href);
  const graphics = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return null;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    gl.clearColor(1, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    const pixel = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return {
      browser: navigator.userAgent, version: gl.getParameter(gl.VERSION), pixel: [...pixel],
      vendor: info ? gl.getParameter(info.UNMASKED_VENDOR_WEBGL) : null,
      renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null,
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    };
  });
  await testInfo.attach("graphics", { body: JSON.stringify(graphics), contentType: "application/json" });
  expect(graphics, "Actual WebGL2 context required for acceptance").not.toBeNull();
  expect(graphics!.pixel).toEqual([255, 0, 0, 255]);
  await page.getByRole("button", { name: "Enter 3D plaza" }).click();
  const plaza = page.locator(".world-scene canvas");
  await expect(plaza).toBeVisible();
  await expect(plaza).toHaveAttribute("data-hotspots", /chess/);
  await page.getByRole("button", { name: "Forward", exact: true }).click();
  const before = JSON.parse((await plaza.getAttribute("data-pose"))!);
  const hotspot = JSON.parse((await plaza.getAttribute("data-hotspots"))!).chess;
  const bounds = (await plaza.boundingBox())!;
  await plaza.click({ position: { x: bounds.width * hotspot.x, y: bounds.height * hotspot.y } });
  await expect(page).toHaveURL(/\/world\/chess$/);
  const canvas = page.locator(".chess-scene canvas");
  await expect(canvas).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(1);
  await canvas.evaluate(element => {
    (window as unknown as { frames: string[] }).frames = [];
    new MutationObserver(() => {
      const value = (element as HTMLElement).dataset.moveFrame;
      if (value) (window as unknown as { frames: string[] }).frames.push(value);
    }).observe(element, { attributes: true, attributeFilter: ["data-move-frame"] });
  });
  const size = (await canvas.boundingBox())!.width;
  for (const y of [.60, .525]) await canvas.click({ position: { x: size * .545, y: size * y } });
  await expect(page.locator(".chess-move-list")).toContainText("e4");
  await expect.poll(() => page.evaluate(() => (window as unknown as { frames: string[] }).frames.length)).toBeGreaterThan(1);
  const frames = await page.evaluate(() => (window as unknown as { frames: string[] }).frames.map(value => JSON.parse(value)));
  expect(frames.some(frame => frame.square === "e4" && frame.progress > 0 && frame.progress < 1)).toBe(true);
  await page.getByRole("button", { name: "← Return to world" }).click();
  await expect(plaza).toBeVisible();
  await expect(plaza).toHaveAttribute("data-pose", /position/);
  const after = JSON.parse((await plaza.getAttribute("data-pose"))!);
  for (const key of ["position", "target"] as const) for (let i = 0; i < 3; i++) expect(after[key][i]).toBeCloseTo(before[key][i], 4);
  await expect(page.locator("canvas")).toHaveCount(1);
  const gardenSpot = JSON.parse((await plaza.getAttribute("data-hotspots"))!)["signal-garden"];
  const plazaBounds = (await plaza.boundingBox())!;
  await plaza.click({ position: { x: plazaBounds.width * gardenSpot.x, y: plazaBounds.height * gardenSpot.y } });
  await expect(page).toHaveURL(/\/world\/signal-garden$/);
  const garden = page.locator(".world-scene canvas");
  await expect(garden).toBeVisible();
  await expect(garden).toHaveAttribute("data-beacons", /x/);
  const points = JSON.parse((await garden.getAttribute("data-beacons"))!);
  const gardenBounds = (await garden.boundingBox())!;
  for (const [index, name] of ["Amber", "Mint", "Violet"].entries()) {
    const point = points[index];
    await garden.click({ position: { x: gardenBounds.width * point.x, y: gardenBounds.height * point.y } });
    await expect(page.getByRole("button", { name: `${name} beacon: on` })).toBeVisible();
  }
  await expect(page.getByText("The garden circuit is complete.")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(1);
  const canLose = await garden.evaluate(element => {
    const extension = (element as HTMLCanvasElement).getContext("webgl2")?.getExtension("WEBGL_lose_context");
    if (!extension) return false;
    extension.loseContext();
    return true;
  });
  if (canLose) {
    await expect(page.getByText("3D is unavailable. Use the garden controls below.")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await page.getByRole("button", { name: "Retry 3D garden" }).click();
    await expect(garden).toBeVisible();
    await expect(page.getByText("The garden circuit is complete.")).toBeVisible();
  } else {
    testInfo.annotations.push({ type: "context-loss", description: "WEBGL_lose_context unavailable" });
  }
  await page.getByRole("button", { name: "← Return to world" }).click();
  await expect(page).toHaveURL(/\/world$/);
  await expect(page.getByRole("button", { name: /Signal Garden Light/ })).toBeFocused();
  await expect(plaza).toHaveAttribute("data-pose", /position/);
  const restored = JSON.parse((await plaza.getAttribute("data-pose"))!);
  for (const key of ["position", "target"] as const) {
    for (let i = 0; i < 3; i++) expect(restored[key][i]).toBeCloseTo(before[key][i], 4);
  }
  await page.getByRole("button", { name: /MAX-CHESS Play/ }).click();
  await expect(page.locator(".chess-move-list")).toContainText("e4");
  await expect(page.locator("canvas")).toHaveCount(1);
});
