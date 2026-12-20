import { expect, test } from "../fixtures";

test.beforeEach(async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
});

test("restores an unofficial bracket without accepting a forged result", async ({ page }) => {
  const bracket = page.locator("#tournament");
  const record = {
    format: "max-chess/local-bracket/1",
    authority: "manual-unverified",
    formatName: "four-player single elimination",
    semifinals: [{ pairing: ["Aster", "Beryl"], winner: "Aster" }, { pairing: ["Cedar", "Dahlia"], winner: null }],
    final: null,
  };
  await bracket.getByText("Restore an unofficial bracket", { exact: true }).click();
  const source = bracket.getByLabel("Unofficial bracket JSON");
  await source.fill(JSON.stringify(record));
  await bracket.getByRole("button", { name: "Restore local bracket" }).click();
  await expect(bracket.getByText("Unofficial bracket restored in this tab.")).toBeVisible();
  await expect(bracket.getByRole("button", { name: /^Aster/ }).last()).toBeDisabled();
  await source.fill(JSON.stringify({ ...record, authority: "official" }));
  await bracket.getByRole("button", { name: "Replace local bracket" }).click();
  await expect(bracket.getByRole("alert")).toContainText("could not be restored");
  await bracket.getByRole("button", { name: /^Dahlia/ }).click();
  await bracket.getByRole("button", { name: /^Aster/ }).last().click();
  await expect(bracket.getByText("Champion: Aster")).toBeVisible();
  await page.reload();
  await expect(bracket.getByText("Champion: Aster")).toBeVisible();
});

test("reports only the selected replay prefix and clears stale import feedback", async ({ page }) => {
  const draft = () => page.evaluate(() => sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn"));
  const initial = await draft();
  await page.getByText("Import a game or position", { exact: true }).click();
  const input = page.getByLabel("Arena record");
  await input.fill("1. e9");
  await page.getByRole("button", { name: "Open study" }).click();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await input.fill("1. e4 d5 2. exd5 Qxd5 *");
  await expect(input).toHaveAttribute("aria-invalid", "false");
  await page.getByRole("button", { name: "Open study" }).click();
  const render = page.getByRole("region", { name: "MAX Render", exact: true });
  await render.getByText("Replay totals by side").click();
  await render.getByRole("button", { name: /^Show ply 2,/ }).click();
  await expect(render.getByRole("table", { name: "Board facts through ply 2" }).getByRole("row", { name: /^White/ }).getByRole("cell"))
    .toHaveText(["1", "0", "0", "0"]);
  await render.getByRole("button", { name: /^Show ply 3,/ }).click();
  await expect(render.getByRole("table", { name: "Board facts through ply 3" }).getByRole("row", { name: /^White/ }).getByRole("cell"))
    .toHaveText(["2", "1", "0", "0"]);
  expect(await draft()).toBe(initial);
});

test("saves Academy completion in this tab only after correct chess outcomes", async ({ page }) => {
  const academy = page.locator("#academy");
  const answer = academy.getByLabel("Choose a legal move");
  const verify = () => academy.getByRole("button", { name: "Check answer" }).click();
  await answer.selectOption("Qe6");
  await verify();
  await expect(academy).toContainText("0 of 2 lessons complete");
  await answer.selectOption("Qg7");
  await verify();
  await expect(academy).toContainText("1 of 2 lessons complete");
  expect(await page.evaluate(() => sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-academy-foundations")))
    .toBe('["mate"]');
  await page.reload();
  await expect(academy).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-academy-foundations"))).toBe('["mate"]');
  await expect(academy.getByRole("heading", { name: "Recognise stalemate" })).toBeVisible();
  await answer.selectOption("Qg7");
  await verify();
  await expect(academy).toContainText("1 of 2 lessons complete");
  await answer.selectOption("Qg6");
  await verify();
  await expect(academy).toContainText("2 of 2 lessons complete");
  await page.reload();
  await expect(academy).toContainText("2 of 2 lessons complete");
  await expect(page.getByRole("group", { name: "Move history" }).getByRole("button")).toHaveCount(0);
});
