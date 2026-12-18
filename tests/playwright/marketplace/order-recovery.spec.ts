import { expect, test } from "../fixtures";

test("order recovery only uses the current customer's history", async ({ page, baseURL }) => {
  let customer = "";
  const orderRequests: string[] = [];
  await page.route("**/api/account", route => customer
    ? route.fulfill({ json: { id: customer, name: customer } })
    : route.fulfill({ status: 401, json: {} }));
  await page.route("**/api/orders**", route => {
    orderRequests.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
    return route.fulfill({ json: customer === "owner" ? [{ id: "fixture-order", title: "Canvas", status: "pending" }] : [] });
  });
  await page.goto(new URL("/account?order=fixture-order", baseURL).href);
  await expect(page.getByRole("button", { name: /Continue to secure sign-in/ })).toBeVisible();
  expect(orderRequests).toEqual([]);
  customer = "owner";
  await page.reload();
  await expect(page.getByRole("region", { name: "Order details" })).toContainText("Canvas · pending");
  const priorReads = orderRequests.length;
  await page.getByRole("button", { name: "Clear order selection" }).click();
  await page.getByRole("textbox", { name: "Order reference" }).fill("fixture-order");
  await page.getByRole("button", { name: "Find order" }).click();
  await expect(page).toHaveURL(/order=fixture-order$/);
  expect(orderRequests).toHaveLength(priorReads);
  customer = "other";
  await page.reload();
  await expect(page.getByRole("region", { name: "Order details" })).toContainText("ORDER_NOT_AVAILABLE");
  await expect(page.getByText("Canvas", { exact: false })).toHaveCount(0);
  expect(orderRequests.length).toBeGreaterThan(priorReads);
  expect(new Set(orderRequests)).toEqual(new Set(["GET /api/orders"]));
});
