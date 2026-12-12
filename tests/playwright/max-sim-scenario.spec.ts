import { expect, test } from "./fixtures";

test("runs a local comparison and keeps the recorded scenario viewer available", async ({ page, baseURL }) => {
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "MAX-SIM" }).click();
  await expect(page).toHaveURL(/\/portal\/max-sim$/);
  const lab = page.getByRole("region", { name: "What-if lab" });
  await expect(lab.getByText("EXAMPLE MODEL")).toBeVisible();
  await lab.getByLabel("Option A success chance (%)").fill("0");
  await lab.getByLabel("Option B success chance (%)").fill("100");
  await lab.getByLabel("Number of trials").fill("100");
  const mutations: string[] = [];
  page.on("request", request => { if (request.method() !== "GET") mutations.push(request.url()); });
  await lab.getByRole("button", { name: "Run comparison" }).click();
  await expect(lab.getByText("0 successes · 0.0%", { exact: false })).toBeVisible();
  await expect(lab.getByText("100 successes · 100.0%", { exact: false })).toBeVisible();
  await expect(lab.getByText(/Replay verified/)).toBeVisible();
  await page.getByRole("main").getByLabel("Game ID").fill("synthetic-game");
  await page.reload();
  await expect(lab.getByLabel("Option A success chance (%)")).toHaveValue("0");
  await expect(lab.getByText("100 successes · 100.0%", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recorded game scenarios" })).toBeVisible();
  await expect(page.getByRole("main").getByLabel("Game ID")).toHaveValue("synthetic-game");
  expect(mutations).toEqual([]);
});
