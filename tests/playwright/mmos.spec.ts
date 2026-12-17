import { expect, test } from "./fixtures";

test("Governor training: rehearse handoffs, rejected pilot and close with no external actions", async ({
  page,
  baseURL,
}) => {
  const writes: string[] = [];
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    (route) => {
      if (route.request().method() !== "GET")
        writes.push(route.request().method());
      return route.fulfill({
        status: 503,
        json: { error: "Synthetic outage" },
      });
    },
  );
  await page.clock.install();
  await page.goto(new URL("/portal/marketplace", baseURL).href);
  const drill = page
    .locator("section")
    .filter({
      has: page.getByRole("heading", { name: "Daily operating brief" }),
    })
    .last();
  await expect(drill).toContainText("Bank settlement unknown");
  await expect(drill).toContainText("Missing settlement evidence");
  await drill.getByText("16 departments", { exact: false }).click();
  await expect(drill.getByRole("listitem")).toHaveCount(16);
  await drill
    .getByRole("button", { name: "Simulate MAX declining pilot" })
    .click();
  const order = drill.locator("p").filter({ hasText: "D10 Unresolved order" });
  await expect(order).toContainText("Owner: D02 duty");
  await expect(order).toContainText("Policy: synthetic-handoff-v1");
  const deadline = await order.locator("time").getAttribute("datetime");
  expect(deadline).toBeTruthy();
  await page.clock.fastForward(3_630_000);
  await expect(order).toContainText("Overdue");
  await expect(order).toContainText("Age: 60 min");
  await order.getByRole("button", { name: "Assign to D10" }).click();
  await expect(order).toContainText("Owner: D10 lead");
  await expect(order.locator("time")).toHaveAttribute("datetime", deadline!);
  await order.getByRole("button", { name: "Record simulated resolution" }).click();
  const assign = drill.getByRole("button", { name: /Assign to/ });
  const n = await assign.count();
  expect(n).toBeGreaterThan(4);
  for (let i = 0; i < n; i++) {
    await assign.first().click();
    await drill
      .getByRole("button", { name: "Record simulated resolution" })
      .click();
  }
  await drill.getByRole("button", { name: "Prepare daily close" }).click();
  await drill
    .getByRole("button", { name: "Simulate independent review" })
    .click();
  await expect(drill.getByRole("status")).toContainText("Exercise complete");
  expect(writes).toEqual([]);
});
