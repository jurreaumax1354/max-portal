import { expect, test } from "./fixtures";

test("carries the same conversation and draft across workspaces and sends only opted-in context", async ({ page, baseURL }) => {
  const messages: { conversationId: string; message: string }[] = [];
  await page.route("**/api/bemax/chat", async (route) => {
    messages.push(route.request().postDataJSON());
    await route.fulfill({ json: { response: "Synthetic browser test reply", confidence: 0.5, memoriesUsed: [] } });
  });
  await page.goto(new URL("/portal/dashboard", baseURL).href);
  const panel = page.getByRole("complementary", { name: "BE-MAX intelligence companion" });
  const prompt = panel.getByRole("textbox", { name: "Ask BEEMAX" });
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(panel.getByText("Conversation ready")).toBeVisible();
  await prompt.fill("Summarise the current priorities.");
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect(panel.getByRole("region", { name: "BEEMAX response" })).toContainText("Synthetic browser test reply");
  await prompt.fill("What should I check next?");
  await nav.getByRole("link", { name: "MAX-MEDIA", exact: true }).click();
  await expect(page).toHaveURL(/mission-control\?domain=max-media#projects$/);
  await expect(nav.getByRole("link", { name: "MAX-MEDIA", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(panel.getByText("Workspace: MAX-MEDIA")).toBeVisible();
  await expect(prompt).toHaveValue("What should I check next?");
  await panel.getByText("Context details").click();
  await expect(panel.getByText("Not shared", { exact: true })).toBeVisible();
  await panel.getByRole("checkbox", { name: "Include workspace name in chat" }).check();
  await expect(panel.getByText("Workspace name only", { exact: true })).toBeVisible();
  await panel.getByText("Context details").click();
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => messages.length).toBe(2);
  expect(messages[0]?.message).toBe("Summarise the current priorities.");
  expect(messages[1]?.message).toBe("Workspace: MAX-MEDIA\n\nWhat should I check next?");
  expect(messages[0]?.conversationId).toBeTruthy();
  expect(messages[1]?.conversationId).toBe(messages[0]?.conversationId);
  await panel.getByRole("button", { name: "Open intelligence workspace" }).click();
  await expect(page.getByRole("heading", { name: /BEEMAX Console/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "BEEMAX command surface" })).toHaveCount(1);
  await expect(panel.getByRole("log")).toContainText("What should I check next?");
  await expect(page).toHaveURL(/mission-control\?domain=max-media#projects$/);
  await expect(panel.getByText("Workspace: MAX-MEDIA")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mission Control", exact: true })).toBeHidden();
  await page.getByRole("button", { name: "Return to MAX-MEDIA" }).click();
  await expect(page.getByRole("heading", { name: "Mission Control", exact: true })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Open intelligence workspace" })).toBeFocused();
});

test("opens and collapses the mobile companion by keyboard without covering the workspace", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(new URL("/portal/ecosystem", baseURL).href);
  await page.getByRole("link", { name: "Skip to content" }).waitFor({ state: "attached" });
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const open = page.getByRole("button", { name: "Ask BE-MAX", exact: true });
  const panel = page.getByRole("complementary", { name: "BE-MAX intelligence companion" });
  await expect(panel).toBeHidden();
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(panel).toBeFocused();
  await expect(panel.getByText("Workspace: MAX Universe")).toBeVisible();
  const [companionBox, workspaceBox] = await Promise.all([panel.boundingBox(), page.getByRole("main").boundingBox()]);
  expect(companionBox!.y + companionBox!.height).toBeLessThanOrEqual(workspaceBox!.y);
  expect(await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  })).toBe(0);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(open).toBeFocused();
  await page.keyboard.press("Enter");
  const expand = panel.getByRole("button", { name: "Open intelligence workspace" });
  await expand.focus();
  await page.keyboard.press("Enter");
  await expect(panel).toBeFocused();
  await expect(page.getByRole("heading", { name: /BEEMAX Console/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(expand).toBeFocused();
});

test("keeps the selected project and specialized workspace state across intelligence mode", async ({ page, baseURL }) => {
  const id = "wpux04-test-project";
  const project = { id, name: "Synthetic scoped project", module: "max-media", status: "queued", actor: "dev-bypass",
    factoryHandoff: null, steps: [], dependencies: [], events: [] };
  await page.route("**/api/projects?**", (route) => route.fulfill({ json: { items: [project], nextCursor: null } }));
  await page.route(`**/api/projects/${id}`, (route) => route.fulfill({ json: project }));
  await page.goto(new URL("/portal/mission-control#projects", baseURL).href);
  const panel = page.getByRole("complementary", { name: "BE-MAX intelligence companion" });
  await page.getByRole("button", { name: project.name, exact: true }).click();
  await expect(panel.getByText(`Project: ${project.name}`)).toBeVisible();
  await panel.getByRole("button", { name: "Open intelligence workspace" }).click();
  await expect(panel.getByText(`Project: ${project.name}`)).toBeVisible();
  await page.getByRole("button", { name: "Return to Projects" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(project.name) })).toBeVisible();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "MAX-SIM", exact: true }).click();
  await expect(panel.getByText(`Project: ${project.name}`)).toHaveCount(0);
  const chance = page.getByRole("spinbutton", { name: "Option A success chance (%)" });
  await chance.fill("87");
  await panel.getByRole("button", { name: "Open intelligence workspace" }).click();
  await expect(chance).toBeHidden();
  await page.getByRole("button", { name: "Return to MAX-SIM" }).click();
  await expect(chance).toHaveValue("87");
});

test("keeps three regions on narrow desktop and exposes disclosures on tablet", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1120, height: 820 });
  await page.goto(new URL("/portal/max-sim", baseURL).href);
  const panel = page.getByRole("complementary", { name: "BE-MAX intelligence companion" });
  const main = page.getByRole("main");
  const [desktopPanel, desktopMain] = await Promise.all([panel.boundingBox(), main.boundingBox()]);
  expect(desktopPanel!.x).toBeGreaterThan(desktopMain!.x + desktopMain!.width);

  await page.setViewportSize({ width: 820, height: 920 });
  await expect(panel).toBeHidden();
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await expect(navigation).toBeHidden();
  await page.getByText("Workspace navigation", { exact: true }).click();
  await navigation.getByRole("link", { name: "MAX Universe", exact: true }).click();
  await expect(navigation).toBeHidden();
  await expect(main).toBeFocused();
  await page.getByRole("button", { name: "Ask BE-MAX" }).click();
  await expect(panel).toBeVisible();
  const [tabletPanel, tabletMain] = await Promise.all([panel.boundingBox(), main.boundingBox()]);
  expect(tabletPanel!.y + tabletPanel!.height).toBeLessThanOrEqual(tabletMain!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("revokes workspace consent while a project read is unavailable and keeps it revoked after retry", async ({ page, baseURL }) => {
  const id = "media-context-fixture";
  let available = false;
  const messages: string[] = [];
  await page.route(`**/api/projects/${id}`, (route) => available
    ? route.fulfill({ json: { id, actor: "dev-bypass", name: "Synthetic media context", module: "max-media", status: "queued",
      factoryHandoff: null, steps: [], dependencies: [], events: [] } })
    : route.fulfill({ status: 404, json: { error: "Project not found" } }));
  await page.route("**/api/bemax/chat", (route) => {
    messages.push(route.request().postDataJSON().message);
    return route.fulfill({ json: { response: "Synthetic reply" } });
  });
  await page.goto(new URL("/portal/dashboard", baseURL).href);
  const panel = page.getByRole("complementary", { name: "BE-MAX intelligence companion" });
  const consent = panel.getByRole("checkbox", { name: "Include workspace name in chat" });
  await consent.check();
  // Retain the mounted companion while changing routes and applying a denied URL hint.
  await page.getByRole("link", { name: "MAX-MEDIA", exact: true }).click();
  await page.evaluate((id) => {
    const url = new URL(location.href);
    url.searchParams.set("project", id);
    history.replaceState(history.state, "", url);
    dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
  }, id);
  await panel.getByText("Context details").click();
  await expect(panel.getByText("Not shared while workspace context is unavailable")).toBeVisible();
  await expect(panel.getByText("Project reference from URL")).toBeVisible();
  await expect(consent).toBeChecked();
  await consent.uncheck();
  await expect(consent).toBeDisabled();
  const deniedProject = page.locator("#projects").getByRole("alert").filter({ hasText: "Project not found" });
  await expect(deniedProject).toBeVisible();
  available = true;
  await deniedProject.getByRole("button", { name: "Try again" }).click();
  await expect(panel.getByText("Project: Synthetic media context")).toBeVisible();
  await expect(consent).toBeEnabled();
  await expect(consent).not.toBeChecked();
  await expect(panel.getByText("Conversation ready")).toBeVisible();
  await panel.getByRole("textbox", { name: "Ask BEEMAX" }).fill("What is worth checking?");
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => messages).toEqual(["What is worth checking?"]);
});
