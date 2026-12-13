import { expect, test } from "./fixtures";

test("reopens saved chat and sources, continues it, and starts a new conversation", async ({ page, baseURL }) => {
  const old = { id: "old", title: "Earlier conversation", createdAt: "2026-01-01T10:00:00Z", updatedAt: "2026-01-01T10:00:00Z" };
  const conversations = [old];
  const source = { id: "web-1", title: "Example source", url: "https://example.org/evidence", snippet: "Evidence excerpt", pageStatus: "not_attempted" };
  const reply = "Synthetic response [web-1]. Compare [Official forecast](https://weather.gov/okx) and (https://example.org/path?q=a&b=2). [Unsafe link](javascript:alert(1)) [web-9]";
  const histories: Record<string, unknown[]> = { old: [
    { id: "m1", role: "user", content: "Earlier question" },
    { id: "m2", role: "assistant", content: "Earlier answer [web-1]", metadata: { webSources: [
      source,
      { id: "bad", title: "Unsafe source", url: "javascript:alert(1)", snippet: "Bad" },
    ] } },
  ] };
  let created = 0;
  const chatIds: string[] = [];
  const turnKeys: string[] = [];
  await page.route("**/api/bemax/conversations**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/messages")) {
      const id = decodeURIComponent(path.split("/")[4]!);
      return route.fulfill({ json: histories[id] ?? [] });
    }
    if (request.method() === "GET") return route.fulfill({ json: conversations });
    const id = `new-${++created}`;
    const item = { ...old, id, title: "New conversation" };
    conversations.unshift(item); histories[id] = [];
    return route.fulfill({ status: 201, json: item });
  });
  await page.route("**/api/bemax/memory**", route => route.fulfill({ json: [] }));
  await page.route("**/api/bemax/chat", async (route) => {
    const body = route.request().postDataJSON() as { conversationId: string; message: string };
    chatIds.push(body.conversationId);
    turnKeys.push(route.request().headers()["idempotency-key"] ?? "");
    if (turnKeys.length === 1) return route.fulfill({ status: 503, json: { error: "Fixture interrupted turn" } });
    histories[body.conversationId]!.push({ id: "m3", role: "user", content: body.message }, { id: "m4", role: "assistant", content: reply, metadata: { webSources: [source] } });
    await route.fulfill({ json: { response: reply, confidence: 0.5, memoriesUsed: [], webSources: [source] } });
  });
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  const hud = page.getByRole("region", { name: "BEEMAX command surface" });
  await expect(hud.getByText("Conversation ready")).toBeVisible();
  await expect(hud.getByText("Earlier question")).toBeVisible();
  await expect(hud.getByRole("link", { name: "Source 1: Example source" })).toHaveAttribute("href", source.url);
  expect(created).toBe(0);
  await hud.getByText("Sources for this answer").click();
  await expect(hud.getByRole("link", { name: "Example source", exact: true })).toHaveAttribute("href", "https://example.org/evidence");
  await expect(hud.getByText("Unsafe source")).toHaveCount(0);
  await hud.getByLabel("Ask BEEMAX").fill("Hello there");
  await hud.getByRole("button", { name: "Send" }).click();
  await expect(hud.getByText("Fixture interrupted turn")).toBeVisible();
  await hud.getByLabel("Ask BEEMAX").fill("Hello there");
  await hud.getByRole("button", { name: "Send" }).click();
  const response = hud.getByRole("region", { name: "BEEMAX response" });
  await expect(response.getByRole("link", { name: "Source 1: Example source" })).toHaveAttribute("href", source.url);
  const weather = response.getByRole("link", { name: "Official forecast" });
  await expect(weather).toHaveAttribute("href", "https://weather.gov/okx");
  await expect(weather).toHaveAttribute("rel", "noopener noreferrer");
  await expect(response.getByRole("link", { name: "https://example.org/path?q=a&b=2" })).toHaveAttribute("href", "https://example.org/path?q=a&b=2");
  await expect(response.getByText("[Unsafe link](javascript:alert(1)) [web-9]", { exact: false })).toBeVisible();
  await expect(response.getByRole("link", { name: /Unsafe link|Source 9/ })).toHaveCount(0);
  expect(chatIds).toEqual(["old", "old"]);
  expect(turnKeys[0]).toMatch(/^[a-f0-9-]{36}$/);
  expect(turnKeys[1]).toBe(turnKeys[0]);
  await expect(hud.getByRole("log").getByText("Hello there")).toHaveCount(1);
  await hud.getByRole("button", { name: "New conversation", exact: true }).click();
  await expect(hud.getByText("Earlier question")).toHaveCount(0);
  await hud.getByText("Recent conversations", { exact: true }).click();
  await hud.getByRole("button", { name: /Earlier conversation/ }).click();
  await expect(hud.getByText("Hello there")).toBeVisible();
  await expect(hud.getByRole("log").getByRole("link", { name: "Official forecast" })).toHaveAttribute("href", "https://weather.gov/okx");
  await hud.getByLabel("Ask BEEMAX").fill("Unsent draft survives reload");
  await hud.getByLabel("Game ID").fill("saved-tool-game");
  await page.reload();
  await expect(hud.getByText("Conversation ready")).toBeVisible();
  await expect(hud.getByText("Earlier question")).toBeVisible();
  await expect(hud.getByRole("log").getByRole("link", { name: "Official forecast" })).toHaveAttribute("href", "https://weather.gov/okx");
  await expect(hud.getByLabel("Ask BEEMAX")).toHaveValue("Unsent draft survives reload");
  await expect(hud.getByLabel("Game ID")).toHaveValue("saved-tool-game");
});
