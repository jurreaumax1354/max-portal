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
  await panel.getByRole("checkbox", { name: "Include workspace name in chat" }).check();
  await panel.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => messages.length).toBe(2);
  expect(messages[0]?.message).toBe("Summarise the current priorities.");
  expect(messages[1]?.message).toBe("Workspace: MAX-MEDIA\n\nWhat should I check next?");
  expect(messages[0]?.conversationId).toBeTruthy();
  expect(messages[1]?.conversationId).toBe(messages[0]?.conversationId);
  await panel.getByRole("link", { name: "Open intelligence workspace" }).click();
  await expect(page.getByRole("heading", { name: /BEEMAX Console/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "BEEMAX command surface" })).toHaveCount(1);
  await expect(panel.getByRole("log")).toContainText("What should I check next?");
});

test("opens and collapses the mobile companion by keyboard without covering the workspace", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(new URL("/portal/ecosystem", baseURL).href);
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
});
