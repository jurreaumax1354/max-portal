import { readFile } from "node:fs/promises";
import { expect, test } from "../fixtures";

test("practice, academy and evidence stay on the canonical Arena", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.getByRole("button", { name: "Play computer" }).click();
  await page.getByLabel("Practice search").selectOption("1");
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await page.getByRole("button", { name: "e2 white p", exact: true }).click();
  await page.getByRole("button", { name: "e4 empty", exact: true }).click();
  const history = page.getByRole("group", { name: "Move history" }).getByRole("button");
  await expect(history).toHaveCount(2);
  const before = await history.allTextContents();
  const academy = page.getByRole("region", { name: "Finish in one move" });
  await academy.getByLabel("Choose a legal move").selectOption("Qe6");
  await academy.getByRole("button", { name: "Check answer" }).click();
  await expect(academy.getByRole("status")).toContainText("Stalemate");
  await academy.getByLabel("Choose a legal move").selectOption("Qg7");
  await academy.getByRole("button", { name: "Check answer" }).click();
  await expect(academy.getByRole("status")).toContainText("Checkmate");
  expect(await history.allTextContents()).toEqual(before);
  await page.getByText("MAX-FLOW · Evidence by layer").click();
  await page.getByLabel("Evidence layer").selectOption("calculation");
  await expect(page.locator(".flow-evidence").getByRole("status")).toContainText("Weighted pressure shift");
  await page.getByText("Archetype source and scope").click();
  await expect(page.getByText(/canonical status/)).toBeVisible();
  expect(await history.allTextContents()).toEqual(before);
});

test("Portal keeps a local department and commercial handoff inside the staff route", async ({ page }) => {
  await page.goto("http://localhost:5173/portal/domains/max-chess");
  await page.getByText("Department handoffs · operating scope").click();
  await expect(page.getByRole("navigation", { name: "Existing governed workspaces" })
    .getByRole("link", { name: "Marketplace Operations", exact: true })).toHaveAttribute("href", "/portal/marketplace");
  const drill = page.getByRole("region", { name: "Commercial handoff rehearsal" });
  await drill.getByRole("button", { name: "Start synthetic rehearsal" }).click();
  await expect(drill.getByRole("status")).toContainText("overdue");
  await drill.getByRole("button", { name: "Return case to support and resolve" }).click();
  await expect(drill.getByRole("status")).toContainText("Synthetic exception resolved");
  await expect(drill.getByRole("list", { name: "Synthetic review receipts" })).toContainText("resolve");
});

test("exports an anonymous board record and an explicitly unofficial bracket", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await expect(page.getByRole("button", { name: "Two players", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await page.getByRole("button", { name: "e2 white p", exact: true }).click();
  await page.getByRole("button", { name: "e4 empty", exact: true }).click();
  const exportPgn = page.getByRole("button", { name: "Download anonymous replay PGN" });
  const [pgn] = await Promise.all([page.waitForEvent("download"), exportPgn.click()]);
  expect(pgn.suggestedFilename()).toBe("max-chess-replay.pgn");
  const notation = await readFile(await pgn.path(), "utf8");
  expect(notation).toContain("1. e4 *");
  expect(notation).toContain('[White "?"]');
  expect(notation).toContain('[Black "?"]');

  const bracket = page.locator("#tournament");
  for (const [index, player] of ["Alpha", "Bravo", "Charlie", "Delta"].entries()) {
    await bracket.getByPlaceholder("Player " + (index + 1)).fill(player);
  }
  await bracket.getByRole("button", { name: /Create bracket/ }).click();
  await bracket.getByRole("button", { name: /^Alpha/ }).click();
  await bracket.getByRole("button", { name: /^Delta/ }).click();
  await bracket.getByRole("button", { name: /^Alpha/ }).last().click();
  const [record] = await Promise.all([
    page.waitForEvent("download"),
    bracket.getByRole("button", { name: "Export unofficial bracket" }).click(),
  ]);
  expect(record.suggestedFilename()).toBe("max-chess-local-bracket.json");
  expect(JSON.parse(await readFile(await record.path(), "utf8"))).toMatchObject({
    authority: "manual-unverified",
    final: { pairing: ["Alpha", "Delta"], winner: "Alpha" },
  });
});
