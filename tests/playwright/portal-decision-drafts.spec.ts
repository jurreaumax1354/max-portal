import { expect, test } from "./fixtures";

test("restores an approval reason for the selected request only", async ({ page, baseURL }) => {
  const approvals = [
    { id: "one", productId: "a", project: "Alpha", action: "Publish", priority: "High", risk: "High", status: "pending" },
    { id: "two", productId: "b", project: "Beta", action: "Publish", priority: "Low", risk: "Low", status: "pending" },
  ];
  await page.route("**/api/approvals", route => route.fulfill({ json: approvals }));
  await page.goto(new URL("/portal/approvals", baseURL).toString());
  await page.getByRole("button", { name: "Review Beta request two" }).click();
  await page.getByLabel("Override reason").fill("Reason for Beta only");
  await page.reload();
  await expect(page.getByRole("region", { name: "Request review" })).toContainText("REQUEST two");
  await expect(page.getByLabel("Override reason")).toHaveValue("Reason for Beta only");
  await page.getByRole("button", { name: "Review Alpha request one" }).click();
  await expect(page.getByLabel("Override reason")).toHaveValue("");
});

test("retains a research review and retry key through reload", async ({ page, baseURL }) => {
  const workflow = { workflowId: "synthetic-review", name: "Review test", module: "max-sport", type: "research", status: "review", progress: 100, assignedIcvs: [], steps: [], createdAt: "2024-01-01T00:00:00Z", correlationId: "correlation" };
  await page.route("**/api/workflows/history/synthetic-review", route => route.fulfill({ json: { workflow, transitions: [], hasMore: false } }));
  const keys: string[] = [];
  await page.route("**/api/runtime/workflows/synthetic-review**", route => {
    if (route.request().method() === "POST") {
      keys.push(route.request().headers()["idempotency-key"]!);
      return route.fulfill(keys.length === 1 ? { status: 503, json: { error: "Synthetic outage" } } : { json: { status: "completed" } });
    }
    return route.fulfill({ json: { executionEnabled: true, executionMode: "research", resolution: null, assignments: [], result: { summary: "Synthetic result", payload: {} }, events: [] } });
  });
  await page.goto(new URL("/mission-control/history/synthetic-review", baseURL).toString());
  await page.getByLabel("Review note").fill("Review with supporting evidence");
  await page.getByRole("button", { name: "Complete reviewed workflow" }).click();
  await expect(page.getByRole("alert")).toContainText("Synthetic outage");
  await page.reload();
  await expect(page.getByLabel("Review note")).toHaveValue("Review with supporting evidence");
  await page.getByRole("button", { name: "Complete reviewed workflow" }).click();
  await expect(page.getByLabel("Review note")).toHaveValue("");
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
});

test("recovers security and substrate recovery notes", async ({ page, baseURL }) => {
  await page.route("**/api/workflows/security", route => route.fulfill({ json: { scope: "test", lastHour: 0, lastDay: 0, common: [], alerts: [], events: [] } }));
  await page.goto(new URL("/governor/security", baseURL).toString());
  await page.getByLabel("Notes", { exact: true }).fill("Security note draft");
  await page.getByLabel("Assign to staff ID").fill("operator-test");
  await page.reload();
  await expect(page.getByLabel("Notes", { exact: true })).toHaveValue("Security note draft");
  await expect(page.getByLabel("Assign to staff ID")).toHaveValue("operator-test");
  await page.goto(new URL("/portal/institute", baseURL).toString());
  await page.getByLabel("Recovery review / decision reason").fill("Recovery note draft");
  await page.reload();
  await expect(page.getByLabel("Recovery review / decision reason")).toHaveValue("Recovery note draft");
  await page.goto(new URL("/portal/forecasting", baseURL).toString());
  await page.getByRole("slider").fill("12");
  await page.getByLabel("Horizon").selectOption("6");
  await page.reload();
  await expect(page.getByRole("slider")).toHaveValue("12");
  await expect(page.getByLabel("Horizon")).toHaveValue("6");
});

test("recovers seller review notes and Institute decisions", async ({ page, baseURL }) => {
  const submission = { id: "synthetic-submission", title: "Synthetic listing", summary: "Test", category: "game", priceMinor: 0, fileName: "test.txt", fileBytes: 1, contentSha256: "test", status: "pending", reviewNote: null, source: "seller", ownerId: null };
  await page.route("**/api/marketplace/submissions", route => route.fulfill({ json: { items: [submission] } }));
  await page.goto(new URL("/portal/marketplace", baseURL).toString());
  await page.getByRole("button", { name: "Review submissions" }).click();
  await page.getByLabel("Review note").fill("Seller review draft");
  await page.reload();
  await page.getByRole("button", { name: "Review submissions" }).click();
  await expect(page.getByLabel("Review note")).toHaveValue("Seller review draft");
  const record = { id: "synthetic-record", version: 1, title: "Synthetic record", owner: "Test", division: "Research", decision: "pending", registry: "research", hash: "abc", uncertainty: { confidence: null, risk: "low" } };
  await page.route("**/api/uss/records?*", route => route.fulfill({ json: [record] }));
  await page.route("**/api/uss/records/synthetic-record/history", route => route.fulfill({ json: [] }));
  await page.goto(new URL("/portal/institute", baseURL).toString());
  await page.getByRole("button", { name: "Inspect" }).first().click();
  await page.getByLabel("Review / decision reason", { exact: true }).fill("Institute review draft");
  await page.reload();
  await page.getByRole("button", { name: "Inspect" }).first().click();
  await expect(page.getByLabel("Review / decision reason", { exact: true })).toHaveValue("Institute review draft");
});
