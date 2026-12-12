import { expect, test } from "../fixtures";

test("opens destinations and returns to the same page from the world", async ({ page, baseURL }) => {
  await page.route("**/api/games?*", route => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.goto(new URL("/", baseURL).toString());
  const world = page.getByRole("navigation", { name: "Explore world destinations" });
  await expect(world).toBeVisible();
  await world.getByRole("button", { name: /Games/ }).click();
  await expect(page).toHaveURL(/\/games$/);
  await expect(page.getByRole("heading", { name: "Explore games" })).toBeVisible();
  await page.getByRole("button", { name: "Explore 3D world" }).click();
  await expect(world).toBeVisible();
  await page.getByRole("button", { name: "Return to page" }).click();
  await expect(page.getByRole("heading", { name: "Explore games" })).toBeVisible();
});

test("supports direct links to existing product pages", async ({ page, baseURL }) => {
  await page.route("**/api/products/example", route => route.fulfill({ json: { id: "example", slug: "example", title: "Example", summary: "Example", type: "game", priceMinor: 0, currency: "USD", creatorName: "Creator", creatorSlug: "creator", reviews: [] } }));
  await page.goto(new URL("/product/example", baseURL).toString());
  await expect(page.getByRole("heading", { name: "Example", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to library" })).toBeVisible();
});
