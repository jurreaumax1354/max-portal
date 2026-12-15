import { expect, test } from "../fixtures";

for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  test(`keeps a live game isolated through study, Render and review at ${viewport.width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(new URL("/max-chess", baseURL).href);
    const arena = page.getByRole("region", { name: "Chess game", exact: true });
    await arena.getByRole("button", { name: "2D", exact: true }).click();
    const board = arena.getByRole("group", { name: "Chess board", exact: true });
    await board.getByLabel("c2 white p").press("Enter");
    await board.getByLabel("c4 empty").press("Space");
    await expect(board.getByLabel("c4 white p")).toBeVisible();
    const draft = () => page.evaluate(() => sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn"));
    const original = await draft();
    expect(original).toContain("c4");

    await arena.getByText("Import a game or position", { exact: true }).press("Enter");
    const record = arena.getByLabel("Arena record");
    await record.fill("1. e4 Qh9 *");
    await arena.getByRole("button", { name: "Open study" }).click();
    await expect(arena.getByRole("alert")).toContainText("Check the PGN");
    await expect(board.getByLabel("c4 white p")).toBeVisible();
    await record.fill("1. e4 d5 2. exd5 Qxd5 *");
    await arena.getByRole("button", { name: "Open study" }).click();
    await expect(board.getByLabel("d5 black q")).toBeVisible();
    const render = page.getByRole("region", { name: "MAX Render", exact: true });
    await render.getByLabel("Show moments").selectOption({ label: "Checks & captures" });
    const moments = render.getByRole("group", { name: "Replay moments" });
    await expect(moments.getByRole("button")).toHaveCount(2);
    await moments.getByRole("button", { name: /Show ply 3, exd5/ }).press("Enter");
    await expect(render.getByRole("img", { name: "Board after exd5, e4 to d5" })).toBeVisible();
    await expect(board.getByLabel("d5 white p")).toBeVisible();
    await render.getByLabel("Draw paths").selectOption("single");
    await expect(render.locator("svg path")).toHaveCount(1);
    await render.getByLabel("Draw paths").selectOption("career");
    await expect(render.locator("svg path")).toHaveCount(2);
    await arena.getByRole("button", { name: "Return to live board" }).click();
    await expect(board.getByLabel("d5 black q")).toBeVisible();
    expect(await draft()).toBe(original);

    await arena.getByRole("link", { name: "Prepare a review" }).click();
    const review = page.locator("#validation");
    await review.getByRole("button", { name: "Use current Arena game" }).click();
    await expect(review.getByLabel("PGN text")).toHaveValue(/1\. e4 d5 2\. exd5 Qxd5/);
    const side = review.getByLabel("Player under review", { exact: true });
    await expect(side).toBeFocused();
    await side.selectOption("b");
    await review.getByRole("button", { name: /Add to review/ }).click();
    await expect(review.getByRole("button", { name: /Game 01 .*Black under review .*4 plies/ })).toBeVisible();
    for (const panel of [arena, render, review]) {
      expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    const resume = arena.getByRole("button", { name: "Resume original game" });
    page.once("dialog", dialog => dialog.accept());
    await resume.click();
    await expect(board.getByLabel("c4 white p")).toBeVisible();
    await review.getByRole("button", { name: "Study Game 1 in Arena" }).click();
    await expect(board.getByLabel("d5 black q")).toBeVisible();
    await arena.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(board.getByLabel("d5 white p")).toBeVisible();
    await expect(review.locator(".validation-moves")).toContainText("Qxd5");
    expect(await draft()).toBe(original);
    await page.reload();
    await arena.getByRole("button", { name: "2D", exact: true }).click();
    await expect(board.getByLabel("c4 white p")).toBeVisible();
    await expect(resume).toHaveCount(0);
    await expect(review.getByText("1 / 10 GAMES")).toBeVisible();
  });
}

test("traces a lens match through opponent study, practice and a private replay export", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess#validation", baseURL).href);
  await page.getByLabel("PGN text").fill('[Black "Fixture Opponent"]\n\n1. e4 d5 2. exd5 Nf6 3. d4 *');
  await page.getByLabel("Player under review", { exact: true }).selectOption("w");
  await page.getByRole("button", { name: /Add to review/ }).click();
  await page.getByRole("button", { name: "Explore development" }).click();
  const panel = page.getByRole("region", { name: "Player development" });
  await panel.getByText("Opponent study · compare both sides").click();
  await expect(panel).not.toContainText("Fixture Opponent");
  await panel.getByLabel(/Show PGN opponents/).check();
  await panel.getByRole("combobox", { name: "PGN opponent", exact: true }).selectOption("Fixture Opponent");
  await panel.getByLabel("Study phase").selectOption("Development");
  await expect(panel.getByLabel("Reviewed player lens match rate")).toHaveAttribute("value", "1");
  await expect(panel.getByLabel("Opposing side lens match rate")).toHaveAttribute("value", "0");
  await panel.getByText(/Archetype Universe · explore all/).click();
  await panel.getByRole("button", { name: /Drunkin Tiger/ }).click();
  await expect(panel).toContainText("challenge the interpretation");
  await panel.getByRole("button", { name: "Practice 2. exd5" }).click();
  await panel.getByLabel("Try another move").selectOption("e5");
  await expect(panel.locator(".practice-turn")).toContainText("Alternative · e5");
  const replay = panel.getByRole("region", { name: "Review replay" });
  await expect(replay).toContainText("Ply 3: exd5");
  const started = page.waitForEvent("download");
  await replay.getByRole("button", { name: "Download analysis JSON" }).click();
  const stream = await (await started).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  const json = Buffer.concat(chunks).toString();
  expect(json).not.toContain("Fixture Opponent");
  const report = JSON.parse(json);
  expect(report.format).toBe("max-chess/render/1");
  expect(report.events).toHaveLength(5);
  expect(report.events[2]).toMatchObject({ schema: "max-chess/analysis/1", ply: 3, san: "exd5", captured: "bp@d7", after: report.events[3].before });
});
