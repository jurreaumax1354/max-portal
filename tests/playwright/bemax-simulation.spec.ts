import { expect, test } from "./fixtures";

test("BEEMAX opens and runs a local comparison without calling a provider", async ({ page, baseURL }) => {
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  const hud = page.getByRole("region", { name: "BEEMAX command surface" });
  await expect(hud.getByText("Conversation ready")).toBeVisible();
  await page.waitForLoadState("networkidle");
  const requests: string[] = [];
  page.on("request", request => requests.push(request.url()));
  await hud.getByLabel("Ask BEEMAX").fill("run MAX-SIM comparison");
  await hud.getByRole("button", { name: "Send" }).click();
  await expect(hud.getByText(/Choose your assumptions/)).toBeVisible();
  const lab = hud.getByRole("region", { name: "What-if lab" });
  await lab.getByLabel("Option A success chance (%)").fill("0");
  await lab.getByLabel("Option B success chance (%)").fill("100");
  await lab.getByLabel("Number of trials").fill("100");
  await lab.getByRole("button", { name: "Run comparison" }).click();
  await expect(lab.getByText("0 successes · 0.0%", { exact: false })).toBeVisible();
  await expect(lab.getByText("100 successes · 100.0%", { exact: false })).toBeVisible();
  await expect(lab.getByText(/Inputs are assumptions, not real-world predictions/)).toBeVisible();
  expect(requests).toEqual([]);
  await hud.getByRole("button", { name: "Close MAX-SIM comparison" }).click();
  await expect(lab).toHaveCount(0);
});

test("MAX-SIM lookup reports only matching stored evidence", async ({ page, baseURL }) => {
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  const tools = page.getByRole("region", { name: "BEEMAX tools" });
  const id = tools.getByLabel("Game ID");
  const load = tools.getByRole("button", { name: "Load latest" });
  await id.fill("ux002-absent-game");
  const response = page.waitForResponse(r => r.url().endsWith("/api/bemax/tools/execute"));
  await load.click();
  expect(await (await response).json()).toEqual({ success: true, output: { run: null, rootNode: null } });
  await expect(tools.getByText("No completed run recorded for ux002-absent-game.")).toBeVisible();

  const run = { id: "run-42", gameId: "game 42", createdAt: "2026-01-02T00:00:00Z", sport: "NBA", baselineWinProb: 60 };
  let withNodes = false;
  await page.route("**/api/bemax/tools/execute", async route => {
    expect(route.request().postDataJSON()).toEqual({ toolId: "max-sim.latest", input: { gameId: await id.inputValue() } });
    await route.fulfill({ json: { success: true, output: { run, rootNode: withNodes ? { id: "root", condition: "Opening possession" } : null } } });
  });
  await id.fill(run.gameId);
  await load.click();
  await expect(tools.getByText(/Run run-42 · Recorded 2026-01-02T00:00:00Z · No scenario nodes/)).toBeVisible();
  withNodes = true;
  await load.click();
  await expect(tools.getByText(/Root scenario: Opening possession/)).toBeVisible();
  await id.fill("different-game");
  await expect(tools.getByText(/run-42/)).toHaveCount(0);
  await load.click();
  await expect(tools.getByRole("alert")).toContainText("Could not verify");
  await expect(tools.getByText(/Opening possession/)).toHaveCount(0);
});
