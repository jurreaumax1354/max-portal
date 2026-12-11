import { expect, test } from "./fixtures";

test("Governor can run a BEEMAX read command without write confirmation", async ({ page, baseURL }) => {
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  await expect(page.getByRole("heading", { name: "Governor command operations" })).toBeVisible();
  await page.getByRole("textbox", { name: "Command", exact: true }).fill("Show dashboard");
  await page.getByRole("button", { name: "Run command" }).click();
  await expect(page.locator(".bemax-command-operations pre")).toContainText("projects");
  await expect(page.getByRole("group", { name: "Confirm command" })).toHaveCount(0);
});

test("Governor writes are previewed and require a second explicit confirmation", async ({ page, request, baseURL }) => {
  const headers = { Authorization: "Bearer dev-bypass" };
  const roles = { "research-icv": "research", "analysis-icv": "analysis", "writer-icv": "writing", "review-icv": "review" };
  for (const [id, role] of Object.entries(roles)) {
    const existing = await request.get(`/api/registry/icvs/${id}`, { headers });
    if (existing.status() === 404) {
      const created = await request.post("/api/registry/icvs", {
        headers, data: { id, role, name: `Synthetic ${role}`, domain: "global", supervisor: "governor" },
      });
      expect(created.status()).toBe(201);
    } else expect(existing.status()).toBe(200);
  }
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  const name = `E2E command preview ${Date.now()}`;
  await page.getByRole("textbox", { name: "Command", exact: true }).fill(`Create project: ${name}`);
  await page.getByRole("button", { name: "Run command" }).click();
  await expect(page.getByRole("group", { name: "Confirm command" })).toBeVisible();
  const before = await request.get("/api/projects?limit=100", { headers });
  expect(before.ok()).toBe(true);
  expect((await before.json()).items).not.toContainEqual(expect.objectContaining({ name }));
  await page.getByRole("button", { name: "Confirm and execute" }).click();
  const response = page.locator('.bemax-command-operations pre[aria-live="polite"]');
  await expect(response).toContainText(name);
  const result = JSON.parse((await response.textContent())!);
  expect(result.result).toMatchObject({ status: 201, body: { name, status: "queued" } });
});
