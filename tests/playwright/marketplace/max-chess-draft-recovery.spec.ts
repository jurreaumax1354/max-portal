import { readFile } from "node:fs/promises";
import { expect, test } from "../fixtures";

test("reports an unreadable saved game and allows the original draft to be recovered", async ({ page, baseURL }) => {
  const key = "max-draft-v1:marketplace-tab:chess-game-pgn";
  const original = "1. e4 Qh9 *";
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.evaluate(([storageKey, text]) => sessionStorage.setItem(storageKey, JSON.stringify(text)), [key, original]);
  await page.reload();

  await expect(page.getByText("The saved game could not be restored.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "2D", exact: true }).click();
  const board = page.getByRole("group", { name: "Chess board", exact: true });
  await expect(board.getByRole("button", { name: "e2 white p" })).toBeVisible();
  expect(await page.evaluate(storageKey => sessionStorage.getItem(storageKey), key)).toBe(JSON.stringify(original));

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download original draft" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("max-chess-unrestored-draft.pgn");
  expect(await readFile(await download.path(), "utf8")).toBe(original);

  await board.getByRole("button", { name: "d2 white p" }).click();
  await board.getByRole("button", { name: "d4 empty" }).click();
  await expect(board.getByRole("button", { name: "d4 white p" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await expect(board.getByRole("button", { name: "d4 white p" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download original draft" })).toHaveCount(0);
});
