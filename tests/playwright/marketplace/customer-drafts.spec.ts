import { expect, test } from "../fixtures";

test("recovers product and profile drafts for the same customer only", async ({ page, baseURL }) => {
  let owner = { id: "customer-a", name: "Alice" };
  await page.route("**/api/account", route => route.fulfill({ json: owner }));
  await page.route("**/api/orders", route => route.fulfill({ json: [] }));
  await page.route("**/api/products/example", route => route.fulfill({ json: { id: "release-one", slug: "example", title: "Example", summary: "Example game", type: "game", priceMinor: 0, currency: "USD", creatorName: "Creator", creatorSlug: "creator", reviews: [] } }));
  await page.goto(new URL("/product/example", baseURL).toString());
  await page.getByLabel("Rating").selectOption("4");
  await page.getByLabel("Your review").fill("Customer A review draft");
  await page.reload();
  await expect(page.getByLabel("Rating")).toHaveValue("4");
  await expect(page.getByLabel("Your review")).toHaveValue("Customer A review draft");
  owner = { id: "customer-b", name: "Bob" };
  await page.reload();
  await expect(page.getByLabel("Your review")).toHaveValue("");
  await page.goto(new URL("/account", baseURL).toString());
  await page.getByLabel("Display name").fill("Bob draft");
  await page.reload();
  await expect(page.getByLabel("Display name")).toHaveValue("Bob draft");
  owner = { id: "customer-a", name: "Alice" };
  await page.reload();
  await expect(page.getByLabel("Display name")).toHaveValue("Alice");
});
