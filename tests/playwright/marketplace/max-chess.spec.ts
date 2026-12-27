import { expect, test } from "../fixtures";

test("opens MAX-CHESS from the Marketplace and plays a legal local game", async ({ page, baseURL }) => {
  await page.goto(new URL("/", baseURL).toString());
  await page.getByRole("button", { name: /Browse marketplace/ }).click();
  await page.getByRole("link", { name: /FEATURED EXPERIENCE \/ MAX-GAMES/ }).click();
  await expect(page).toHaveURL(/\/max-chess$/);
  await expect(page.getByRole("heading", { name: "Command Center", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "2D", exact: true }).click();
  const board = page.getByRole("group", { name: "Chess board" });
  await board.getByRole("button", { name: "e2 white p" }).click();
  await expect(board.getByRole("button", { name: "e4 empty" })).toHaveClass(/selected/);
  await board.getByRole("button", { name: "e4 empty" }).click();
  await expect(board.getByRole("button", { name: "e4 white p" })).toBeVisible();
  await expect(page.getByText("Black to move", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await expect(board.getByRole("button", { name: "e4 white p" })).toBeVisible();
  await expect(page.getByText("Black to move", { exact: true })).toBeVisible();
  await expect(page.locator(".chess-move-list")).toContainText("e4");
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export PGN" }).click();
  const pgn = await downloaded;
  expect(pgn.suggestedFilename()).toBe("max-chess-game.pgn");
  const { readFile } = await import("node:fs/promises");
  expect(await readFile((await pgn.path())!, "utf8")).toContain("1. e4");
  await page.getByRole("button", { name: /Undo/ }).click();
  await expect(board.getByRole("button", { name: "e2 white p" })).toBeVisible();
  await expect(page.getByText("White to move", { exact: true })).toBeVisible();
});

test("creates a local bracket and clears the final when a semifinal changes", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).toString());
  await page.getByRole("button", { name: /Create bracket/ }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter four different player names.");
  for (const [i, name] of ["Alice", "Bob", "Cara", "Drew"].entries()) await page.getByLabel(`PLAYER 0${i+1}`).fill(name);
  await page.getByRole("button", { name: /Create bracket/ }).click();
  const matches = page.locator(".chess-match");
  await matches.nth(0).getByRole("button", { name: /Alice/ }).click();
  await matches.nth(1).getByRole("button", { name: /Cara/ }).click();
  await page.reload();
  await expect(matches.nth(2)).toContainText("Cara");
  await matches.nth(2).getByRole("button", { name: /Alice/ }).click();
  await expect(page.getByText("Champion: Alice")).toBeVisible();
  await matches.nth(0).getByRole("button", { name: /Bob/ }).click();
  await expect(page.getByText("Champion: Alice")).toHaveCount(0);
  await expect(matches.nth(2)).toContainText("Bob");
});

test("prepares metadata-hidden games and exports evidence-linked manual scores", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess#validation", baseURL).toString());
  const lab = page.locator("#validation");
  await expect(lab.getByRole("heading", { name: "Test the hypothesis." })).toBeInViewport();
  const pgn = '[Event "Synthetic Event"]\n[White "Private Name"]\n[Black "Opponent Name"]\n[Result "1-0"]\n\n1. e4 {private comment} e5 2. Nf3 Nc6 1-0';
  await lab.getByLabel("PGN text").fill(pgn);
  await lab.getByRole("button", { name: /Add to review/ }).click();
  await expect(lab.getByRole("alert")).toContainText("Choose the side");
  await lab.getByLabel("Player under review", { exact: true }).selectOption("w");
  await lab.getByRole("button", { name: /Add to review/ }).click();
  await expect(lab.getByText("1 / 10 GAMES")).toBeVisible();
  await expect(lab.locator(".validation-moves")).toContainText("e4");
  await expect(lab.locator(".validation-workspace")).not.toContainText("Private Name");
  await expect(lab.locator(".validation-workspace")).not.toContainText("private comment");
  await lab.getByLabel("Piece improvement before commitment").selectOption("7");
  await expect(lab.getByRole("button", { name: "Export review JSON" })).toBeDisabled();
  await lab.locator(".validation-metric").first().getByLabel("Supporting moves / notes").fill("2. Nf3");
  await lab.getByLabel("Player under review: apparent plan").fill("Develop at 2. Nf3");
  await lab.getByLabel("Opponent: apparent plan").fill("Develop at 2...Nc6");
  await page.reload();
  await lab.getByRole("button", { name: /Game 01/ }).click();
  await expect(lab.getByLabel("Piece improvement before commitment")).toHaveValue("7");
  await expect(lab.locator(".validation-metric").first().getByLabel("Supporting moves / notes")).toHaveValue("2. Nf3");
  await expect(lab.getByLabel("Opponent: apparent plan")).toHaveValue("Develop at 2...Nc6");
  const downloaded = page.waitForEvent("download");
  await lab.getByRole("button", { name: "Export review JSON" }).click();
  const download = await downloaded;
  const { readFile } = await import("node:fs/promises");
  const contents = await readFile((await download.path())!, "utf8");
  expect(contents).not.toContain("Private Name");
  expect(contents).not.toContain("private comment");
  const review = JSON.parse(contents);
  expect(review.games[0]).toMatchObject({ number: 1, side: "w", scores: { improvement: { value: "7", evidence: "2. Nf3" } }, comparison: { player: "Develop at 2. Nf3", opponent: "Develop at 2...Nc6" } });
  await lab.getByLabel("PGN text").fill(pgn);
  await lab.getByLabel("Player under review", { exact: true }).selectOption("w");
  await lab.getByRole("button", { name: /Add to review/ }).click();
  await expect(lab.getByRole("alert")).toContainText("already in the batch");
  await lab.getByLabel("Or choose a PGN file").setInputFiles({ name: "game.pgn", mimeType: "application/x-chess-pgn", buffer: Buffer.from("1. d4 d5 2. c4 e6 *") });
  await expect(lab.getByLabel("PGN text")).toHaveValue("1. d4 d5 2. c4 e6 *");
  await lab.getByLabel("Player under review", { exact: true }).selectOption("b");
  await lab.getByRole("button", { name: /Add to review/ }).click();
  await lab.locator(".validation-game").first().getByRole("button", { name: "Remove" }).click();
  await expect(lab.getByRole("button", { name: /Game 02/ })).toBeVisible();
});

test("rejects illegal or empty PGN without adding a game", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess#validation", baseURL).toString());
  const lab = page.locator("#validation");
  await lab.getByLabel("Player under review", { exact: true }).selectOption("w");
  await lab.getByLabel("PGN text").fill("1. e4 e5 2. Qh9 *");
  await lab.getByRole("button", { name: /Add to review/ }).click();
  await expect(lab.getByRole("alert")).toContainText("Could not read this PGN");
  await expect(lab.getByText("0 / 10 GAMES")).toBeVisible();
  await lab.getByLabel("PGN text").fill('[Event "Empty"]\n\n*');
  await lab.getByRole("button", { name: /Add to review/ }).click();
  await expect(lab.getByRole("alert")).toContainText("at least one legal move");
});

test("explicitly saves, loads, exports and deletes an account review", async ({ page, baseURL }) => {
  let stored: { revision: string; payload: unknown } | null = null;
  await page.route("**/api/chess/review**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/save")) {
      const body = route.request().postDataJSON();
      if (stored && body.revision !== stored.revision) return route.fulfill({ status: 409, json: { error: "Load it before saving." } });
      stored = { revision: "a01b2c3d-1234-4321-9876-a01b2c3d4567", payload: body.payload };
      return route.fulfill({ json: { revision: stored.revision } });
    }
    if (path.endsWith("/delete")) { stored = null; return route.fulfill({ json: { deleted: true } }); }
    return route.fulfill({ json: stored ?? { revision: null, payload: null } });
  });
  page.on("dialog", dialog => dialog.accept());
  await page.goto(new URL("/max-chess#validation", baseURL).toString());
  const lab = page.locator("#validation");
  const pgn = '[White "Synthetic Player"]\n\n1. e4 e5 *';
  await lab.getByLabel("PGN text").fill(pgn);
  await lab.getByLabel("Player under review", { exact: true }).selectOption("w");
  await lab.getByRole("button", { name: /Add to review/ }).click();
  await lab.getByRole("button", { name: "Save review to account" }).click();
  await expect(lab.getByRole("status")).toContainText("Review saved to your account.");
  expect(JSON.stringify(stored)).toContain("Synthetic Player");
  const downloadEvent = page.waitForEvent("download");
  await lab.getByRole("button", { name: "Download source PGNs" }).click();
  const { readFile } = await import("node:fs/promises");
  expect(await readFile((await (await downloadEvent).path())!, "utf8")).toContain(pgn);
  await page.reload();
  await lab.getByRole("button", { name: "Save review to account" }).click();
  await expect(lab.getByRole("status")).toContainText("Load it before saving.");
  await lab.getByRole("button", { name: "Load account review" }).click();
  await expect(lab.getByRole("status")).toContainText("Saved review loaded");
  await lab.getByRole("button", { name: "Delete account review" }).click();
  await expect(lab.getByRole("status")).toContainText("deleted");
  await expect(lab.getByText("1 / 10 GAMES")).toBeVisible();
  expect(stored).toBeNull();
});
