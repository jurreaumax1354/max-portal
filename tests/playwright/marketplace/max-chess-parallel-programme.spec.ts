import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "../fixtures";

test("replay distinguishes a draw claim from the recorded result", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.evaluate(() => sessionStorage.setItem("max-draft-v1:marketplace-tab:chess-game-pgn",
    JSON.stringify("1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 *")));
  await page.reload();
  const arena = page.getByRole("region", { name: "Chess game" });
  const status = arena.locator(".match-status");
  await expect(status).toContainText("Draw available");
  await arena.getByRole("group", { name: "Move history" }).getByRole("button").last().click();
  await expect(status).toContainText("Draw available");
  await arena.getByRole("button", { name: "Return to live board" }).click();
  page.once("dialog", dialog => dialog.accept());
  await arena.getByRole("button", { name: "Claim draw" }).click();
  await arena.getByRole("group", { name: "Move history" }).getByRole("button").last().click();
  await expect(status).toContainText("Draw · 1/2-1/2");
  await arena.getByRole("group", { name: "Move history" }).getByRole("button").first().click();
  await expect(status).toContainText("Black to move");
});

test("software 3D showcase follows recorded moves and exports detached analysis scope", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind: string, ...args: unknown[]) {
      return kind.startsWith("webgl") ? null : Reflect.apply(getContext, this, [kind, ...args]);
    } as typeof getContext;
  });
  await page.goto(new URL("/max-chess", baseURL).href);
  const arena = page.getByRole("region", { name: "Chess game" });
  await arena.getByRole("button", { name: "2D", exact: true }).click();
  await arena.getByRole("button", { name: "e2 white p", exact: true }).click();
  await arena.getByRole("button", { name: "e4 empty", exact: true }).click();
  const draft = () => page.evaluate(() => sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn"));
  await expect.poll(draft).toContain("e4");
  const before = await draft();
  const studio = page.getByRole("region", { name: "MAX-CHESS Battle Studio" });
  await studio.getByRole("button", { name: "Tiger vs Monkey" }).click();
  await studio.getByRole("button", { name: "Open 3D replay board" }).click();
  const stage = studio.getByRole("region", { name: "Read-only replay board" });
  const fallback = stage.getByRole("button", { name: "Play in software 3D" });
  await fallback.focus();
  await fallback.press("Enter");
  const board = stage.getByRole("group", { name: "Interactive 3D tournament chess board" });
  await expect(board).toBeFocused();
  await expect(board.locator("canvas")).toBeVisible();
  await studio.getByRole("button", { name: "Next move", exact: true }).click();
  await expect(stage).toContainText("1 / 9 · e4");
  await expect(board.locator("canvas")).toHaveAttribute("data-move-frame", /"square":"e4"/);
  await board.press("Enter");
  await expect(stage).toContainText("1 / 9 · e4");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    studio.getByRole("button", { name: "Download analysis JSON" }).click(),
  ]);
  const analysis = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(analysis).toMatchObject({ format: "max-chess/render/1", scope: { throughPly: 9 }, evidence: expect.stringContaining("heuristics") });
  expect(analysis.scope.from).toBe(analysis.events[0].before);
  expect(analysis.scope.to).toBe(analysis.events.at(-1).after);
  const fingerprint = createHash("sha256").update(JSON.stringify([
    analysis.scope.from, analysis.events.map(({ san, after }: { san: string; after: string }) => [san, after]),
  ])).digest("hex");
  expect(analysis.provenance).toMatchObject({
    scope: "full-record", classification: "unofficial-analysis", selectedPly: 1, moveRecordSha256: fingerprint,
  });
  expect(await draft()).toBe(before);
});

test("Portal exports only the selected synthetic review audit", async ({ page }) => {
  await page.route("**/api/bemax/conversations", route => route.request().method() === "GET"
    ? route.fulfill({ json: [] }) : route.continue());
  await page.goto("http://localhost:5173/portal/domains/max-chess");
  const desk = page.getByRole("region", { name: "Unofficial result review" });
  await desk.getByRole("button", { name: "Open synthetic record" }).click();
  const exportButton = desk.getByRole("button", { name: "Download synthetic audit" });
  await expect(exportButton).toBeDisabled();
  await desk.getByLabel("Review case").selectOption("1");
  await desk.getByLabel("Finding or issue").fill("Scope confirmed");
  await desk.getByRole("button", { name: "Begin review" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), exportButton.click()]);
  const { text, digest } = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(createHash("sha256").update(text).digest("hex")).toBe(digest);
  const { history } = JSON.parse(text);
  expect(history).toHaveLength(1);
  expect(history[0]).toMatchObject({ matchId: "local-match-2", reviewer: null, reason: "Scope confirmed", classification: "synthetic-unofficial" });
  await desk.getByLabel("Review case").selectOption("0");
  await expect(exportButton).toBeDisabled();
});
