import { expect, test } from "../fixtures";

const catalogRelease = {
  id: "test-001", slug: "fixture-desk-tool", title: "Synthetic test fixture: Desk Tool",
  summary: "Synthetic description for catalogue contract testing.", type: "app",
  priceMinor: 1299, currency: "USD", creatorName: "Fixture Studio", creatorSlug: "fixture-studio",
};
const sample = {
  ...catalogRelease, id: "test-002", slug: "fixture-notes", title: "Synthetic test fixture: Notes",
  previewOnly: true, priceMinor: 0,
};
const excludedArt = { ...catalogRelease, slug: "fixture-art", title: "Synthetic excluded artwork", type: "art" };

test("commerce uses catalog reads and returns through the existing product page", async ({ page, baseURL }) => {
  const apiRequests: { method: string; path: string }[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/portal/")) {
      apiRequests.push({ method: request.method(), path: url.pathname });
    }
  });
  await page.route("**/api/products?*", route => route.fulfill({ json: { items: [catalogRelease, sample, excludedArt], nextCursor: null } }));
  await page.route("**/api/apps?*", route => route.fulfill({ json: { items: [catalogRelease, sample], nextCursor: null } }));
  await page.route("**/api/products/fixture-desk-tool", route => route.fulfill({ json: { ...catalogRelease, reviews: [] } }));
  await page.route("**/api/products/fixture-notes", route => route.fulfill({ json: { ...sample, reviews: [] } }));
  await page.route("**/api/account", route => route.fulfill({ status: 401, json: { error: "Not signed in" } }));

  await page.goto(new URL("/world", baseURL).href);
  const directory = page.getByRole("navigation", { name: "World destinations" });
  await expect(directory.getByRole("button")).toHaveCount(4);
  await expect(directory.getByText(/MAX-ART|MAX-GAMES/)).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: /^(Art|Art Studio)$/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Planned destinations" })).toBeVisible();
  expect(apiRequests).toEqual([]);
  await directory.getByRole("button", { name: /MAX-COMMERCE/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/world\/commerce$/);
  await expect(page.getByRole("button", { name: `Inspect ${catalogRelease.title}` })).toBeVisible();
  await expect(page.getByText(excludedArt.title)).toHaveCount(0);
  const apps = page.getByRole("navigation", { name: "Product collections" }).getByRole("button", { name: "Apps" });
  await apps.click();
  await expect(apps).toHaveAttribute("aria-pressed", "true");
  const inspect = page.getByRole("button", { name: `Inspect ${catalogRelease.title}` });
  await inspect.focus();
  await page.keyboard.press("Enter");
  const heading = page.getByRole("heading", { name: "Product inspection" });
  await expect(heading).toBeFocused();
  await expect(page.getByText(catalogRelease.summary)).toBeVisible();
  await expect(page.getByText("By Fixture Studio · US$12.99", { exact: true })).toBeVisible();
  await expect(page.getByText("No product preview image provided.")).toBeVisible();
  await page.getByRole("button", { name: "Next product" }).click();
  await expect(page.getByText("Sample preview only; purchasing is unavailable.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue to Marketplace product" })).toHaveCount(0);
  await page.getByRole("button", { name: "Previous product" }).click();
  await expect(heading).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(inspect).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("link", { name: "Continue to Marketplace product" }).click();
  await expect(page).toHaveURL(/\/product\/fixture-desk-tool$/);
  await expect(page.getByRole("button", { name: "Purchase", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveAttribute("href", /returnTo=/);
  await page.getByRole("link", { name: "Return to product inspection" }).click();
  await expect(page).toHaveURL(/\/world\/commerce\?collection=apps&product=fixture-desk-tool$/);
  await expect(heading).toBeFocused();
  await expect(apps).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /Return to world/ }).click();
  await expect(directory.getByRole("button", { name: /MAX-COMMERCE/ })).toBeFocused();
  expect(apiRequests.every(({ method, path }) =>
    method === "GET" && /^\/api\/(?:products(?:\/fixture-(?:desk-tool|notes))?|apps|account)$/.test(path)
  )).toBe(true);
});

test("showroom isolates collection state and works with failed WebGL and reduced motion", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      if (["webgl", "webgl2", "experimental-webgl"].includes(type)) return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.route("**/api/products?*", route => route.fulfill({ json: { items: [sample], nextCursor: null } }));
  await page.route("**/api/apps?*", route => route.fulfill({ json: { items: [sample], nextCursor: null } }));
  await page.route("**/api/products/fixture-notes", route => route.fulfill({ json: sample }));
  await page.goto(new URL("/world", baseURL).href);
  await page.getByRole("button", { name: "Enter 3D plaza" }).click();
  await expect(page.getByText(/3D is unavailable. Choose a destination/)).toBeVisible();
  const directory = page.getByRole("navigation", { name: "World destinations" });
  await directory.getByRole("button", { name: /MAX-COMMERCE/ }).click();
  await page.getByRole("button", { name: "Apps", exact: true }).click();
  await page.getByRole("link", { name: "Visit Product Showroom" }).click();
  await expect(page.getByRole("heading", { name: "Product Showroom" })).toBeVisible();
  await expect(page.getByRole("button", { name: "All collections" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/3D displays are unavailable/)).toBeVisible();
  const inspect = page.getByRole("button", { name: `Inspect ${sample.title}` });
  await inspect.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Sample preview only; purchasing is unavailable.")).toBeVisible();
  await page.getByRole("button", { name: "Back to products" }).click();
  await expect(inspect).toBeFocused();
  await page.getByRole("button", { name: /Return to world/ }).click();
  await expect(directory.getByRole("button", { name: /Product Showroom/ })).toBeFocused();
  await page.reload();
  await expect(page.getByRole("button", { name: "Use destination list" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("catalog paging, failures, and unavailable product details recover without fake inventory", async ({ page, baseURL }) => {
  let catalogAvailable = false;
  let detailAvailable = false;
  await page.route("**/api/products?*", route => {
    const cursor = new URL(route.request().url()).searchParams.get("cursor");
    if (!catalogAvailable) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: cursor === "24"
      ? { items: [sample, { ...sample, slug: "not/a/product" }], nextCursor: 24 }
      : { items: [excludedArt], nextCursor: 24 } });
  });
  await page.route("**/api/products/fixture-notes", route => !detailAvailable
    ? route.fulfill({ status: 404, json: {} }) : route.fulfill({ json: sample }));
  await page.goto(new URL("/world/commerce", baseURL).href);
  await expect(page.getByRole("alert")).toContainText("catalog is unavailable");
  catalogAvailable = true;
  await page.getByRole("button", { name: "Retry catalog" }).click();
  await expect(page.getByText("No products to display on this page.")).toBeVisible();
  await page.getByRole("button", { name: "More products" }).click();
  await expect(page).toHaveURL(/cursor=24/);
  await expect(page.getByRole("button", { name: "More products" })).toHaveCount(0);
  expect(await page.locator(".commerce-products li").count()).toBe(1);
  await page.getByRole("button", { name: `Inspect ${sample.title}` }).click();
  await expect(page.getByRole("alert")).toContainText("Product details are unavailable");
  await expect(page.getByRole("link", { name: "Continue to Marketplace product" })).toHaveCount(0);
  detailAvailable = true;
  await page.getByRole("button", { name: "Retry product details" }).click();
  await expect(page.getByText("Sample preview only; purchasing is unavailable.")).toBeVisible();
});

test("planned destinations are not live and scene import failure preserves the showroom", async ({ page, baseURL }) => {
  await page.route("**/api/products?*", route => route.fulfill({ json: { items: [sample], nextCursor: null } }));
  await page.route(/\/ShowroomScene(?:[.-]|\.tsx)/, route => route.abort());
  await page.goto(new URL("/world/games", baseURL).href);
  await expect(page.getByText(/This destination is planned/)).toBeVisible();
  await page.goto(new URL("/world/showroom", baseURL).href);
  await page.getByRole("button", { name: "Explore 3D displays" }).click();
  await expect(page.getByText("3D displays could not load. Browse the product list below.")).toBeVisible();
  await expect(page.getByRole("button", { name: `Inspect ${sample.title}` })).toBeVisible();
});
