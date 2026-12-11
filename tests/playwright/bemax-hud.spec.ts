import { expect, test } from "./fixtures";

test("keeps BEEMAX commands accessible without runtime status inside the HUD", async ({ page, baseURL }) => {
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  const hud = page.getByRole("region", { name: "BEEMAX command surface" });
  await expect(hud.getByRole("region", { name: "Runtime status" })).toHaveCount(0);
  await expect(hud.getByRole("heading", { name: "BEEMAX", exact: true })).toBeVisible();
  await hud.getByLabel("Ask BEEMAX").fill("Open MAX-SPORTS");
  await hud.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/portal\/domains\/max-sports$/);
  await expect(page.getByRole("heading", { name: "See the play unfold." })).toBeVisible();
});

test("keeps questions in the HUD and handles MAX-MEDIA commands directly", async ({ page, baseURL }) => {
  const prompts: string[] = [];
  const projects: unknown[] = [];
  await page.route("**/api/projects", async route => {
    if (route.request().method() !== "POST") return route.continue();
    const project = route.request().postDataJSON();
    projects.push(project);
    await route.fulfill({ status: 201, json: { id: "synthetic-discovery", name: project.name } });
  });
  await page.route("**/api/bemax/chat", async (route) => {
    prompts.push(route.request().postDataJSON().message);
    await route.fulfill({ json: { response: "Synthetic discovery answer", confidence: 0.5, memoriesUsed: [] } });
  });
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  const hud = page.getByRole("region", { name: "BEEMAX command surface" });
  const response = hud.getByRole("region", { name: "BEEMAX response" });
  const prompt = hud.getByLabel("Ask BEEMAX");
  const send = hud.getByRole("button", { name: "Send", exact: true });
  await expect(hud.getByText("Conversation ready")).toBeVisible();
  await hud.getByRole("button", { name: "Try a MAX-SIM comparison" }).click();
  await expect(hud.getByRole("region", { name: "What-if lab" })).toBeVisible();
  const question = "How do I start a MAX-MEDIA project?";
  await prompt.fill(question);
  await send.click();
  await expect(response.getByText("Synthetic discovery answer")).toBeVisible();
  await expect(hud.getByRole("region", { name: "What-if lab" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/portal\/bemax$/);
  expect(prompts).toEqual([question]);
  await expect(hud.getByRole("link", { name: "Open portfolio" })).toHaveAttribute("href", "/portal/portfolio");
  await expect(hud.getByRole("link", { name: "Open analytics" })).toHaveAttribute("href", "/portal/analytics");
  await expect(hud.getByRole("link", { name: "Open MAX-MEDIA", exact: true })).toHaveAttribute("href", "/portal/mission-control?domain=max-media#projects");
  const idea = "Why do people return to familiar radio programs after relocating?";
  await prompt.fill(`Create MAX-MEDIA discovery: ${idea}`);
  await send.click();
  const confirmation = hud.getByRole("region", { name: "Confirm project" });
  await expect(confirmation.getByText(idea, { exact: true })).toBeVisible();
  expect(projects).toHaveLength(0);
  await confirmation.getByLabel("Preferred format").selectOption("Documentary");
  await confirmation.getByRole("button", { name: "Create project" }).click();
  await expect(hud.getByRole("link", { name: "View projects in Mission Control" })).toHaveAttribute("href", "/portal/mission-control?project=synthetic-discovery#projects");
  expect(projects).toEqual([expect.objectContaining({ template: "max-layer-discovery-v1", idea, format: "Documentary" })]);
  await prompt.fill("open max media");
  await send.click();
  await expect(page).toHaveURL(/\/portal\/mission-control\?domain=max-media#projects$/);
  await expect(page.getByLabel("Domain")).toHaveValue("max-media");
  expect(prompts).toEqual([question]);
});
