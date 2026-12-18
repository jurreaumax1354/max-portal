import { expect, test } from "../fixtures";

test("returns the customer to their product after sign-in", async ({ page, baseURL }) => {
  let signedIn = false;
  await page.route("**/api/account", route => signedIn ? route.fulfill({ json: { id: "customer", name: "Customer" } }) : route.fulfill({ status: 401, json: { error: "Sign in" } }));
  await page.route("**/api/products/example", route => route.fulfill({ json: { id: "release", slug: "example", title: "Example", summary: "Example product", type: "media", priceMinor: 1299, currency: "USD", creatorName: "Creator", creatorSlug: "creator", reviews: [] } }));
  await page.route("**/api/auth/start", route => route.fulfill({ json: { url: `${baseURL}/account?code=synthetic&state=synthetic` } }));
  await page.route("**/api/auth/complete", route => { signedIn = true; return route.fulfill({ json: { id: "customer", name: "Customer" } }); });
  await page.goto(new URL("/product/example", baseURL).toString());
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Continue to secure sign-in" }).click();
  await expect(page).toHaveURL(/\/product\/example$/);
  await expect(page.getByRole("heading", { name: "Example" })).toBeVisible();
});

test("does not navigate to an external return destination", async ({ page, baseURL }) => {
  await page.route("**/api/account", route => route.fulfill({ status: 401, json: { error: "Sign in" } }));
  await page.route("**/api/auth/start", route => route.fulfill({ json: { url: `${baseURL}/account?code=synthetic&state=synthetic` } }));
  await page.route("**/api/auth/complete", route => route.fulfill({ json: { id: "customer", name: "Customer" } }));
  await page.goto(new URL("/account?returnTo=https%3A%2F%2Fevil.test", baseURL).toString());
  await page.getByRole("button", { name: "Continue to secure sign-in" }).click();
  await expect(page).toHaveURL(new RegExp(`${baseURL}/account$`));
});

test("catalog sign-in retains pagination and focus through failure, refresh, and retry", async ({ page, baseURL }) => {
  let failed = true;
  const item = { id: "release", slug: "canvas", title: "Canvas", summary: "Test art", type: "art",
    priceMinor: 0, currency: "USD", creatorName: "Studio", creatorSlug: "studio", reviews: [] };
  await page.route("**/api/art?*", route => {
    const search = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: { items: search.get("q") === "paint" && search.get("cursor") === "24" ? [item] : [],
      nextCursor: search.get("cursor") === "0" ? 24 : null } });
  });
  await page.route("**/api/products/canvas", route => route.fulfill({ json: item }));
  await page.route("**/api/account", route => route.fulfill({ status: 401, json: {} }));
  let attempt = 0;
  await page.route("**/api/auth/start", route => route.fulfill({ json: { url: `${baseURL}/account?code=synthetic&state=attempt-${++attempt}` } }));
  await page.route("**/api/auth/complete", route => failed
    ? route.fulfill({ status: 401, json: { error: "Sign-in expired; please start again" } })
    : route.fulfill({ json: { id: "customer", name: "Customer" } }));
  await page.goto(new URL("/art", baseURL).href);
  await page.getByRole("searchbox", { name: "Search products" }).fill("paint");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("button", { name: "More products" }).click();
  await page.getByRole("link", { name: /Canvas/ }).click();
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Continue to secure sign-in" }).click();
  await expect(page.getByText("Sign-in expired; please start again")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "Return to catalog results" })).toHaveAttribute("href", "/art?q=paint&cursor=24#catalog");
  failed = false;
  await page.getByRole("button", { name: "Continue to secure sign-in" }).click();
  await expect(page).toHaveURL(/\/art\?q=paint&cursor=24#catalog$/);
  await expect(page.getByRole("link", { name: /Canvas/ })).toBeFocused();
  expect(await page.evaluate(() => sessionStorage.getItem("marketplace-signin-return"))).toBeNull();
  await page.reload();
  await expect(page.getByRole("searchbox", { name: "Search products" })).toHaveValue("paint");
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Apps", exact: true }).click();
  await page.evaluate(() => history.back());
  await expect(page).toHaveURL(/\/art\?q=paint&cursor=24#catalog$/);
});

test("unavailable catalog product focuses the results heading after sign-in", async ({ page, baseURL }) => {
  let available = true;
  const item = { id: "release", slug: "canvas", title: "Canvas", summary: "Test art", type: "art",
    priceMinor: 0, currency: "USD", creatorName: "Studio", creatorSlug: "studio", reviews: [] };
  await page.route("**/api/art?*", route => route.fulfill({ json: { items: available ? [item] : [], nextCursor: null } }));
  await page.route("**/api/products/canvas", route => route.fulfill({ json: item }));
  await page.route("**/api/account", route => route.fulfill({ status: 401, json: {} }));
  await page.route("**/api/auth/start", route => route.fulfill({ json: { url: `${baseURL}/account?code=synthetic&state=synthetic` } }));
  await page.route("**/api/auth/complete", route => { available = false; return route.fulfill({ json: {} }); });
  await page.goto(new URL("/art?q=paint", baseURL).href);
  await page.getByRole("link", { name: /Canvas/ }).click();
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Continue to secure sign-in" }).click();
  await expect(page.getByRole("heading", { name: "Explore art" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "No matches yet" })).toBeVisible();
});

test("cancelled sign-in from a catalog keeps a safe return link", async ({ page, baseURL }) => {
  await page.route("**/api/apps?*", route => route.fulfill({ json: { items: [], nextCursor: null } }));
  await page.route("**/api/account", route => route.fulfill({ status: 401, json: {} }));
  let completed = 0;
  await page.route("**/api/auth/complete", route => { completed++; return route.fulfill({ json: {} }); });
  await page.route("**/api/auth/start", route =>
    route.fulfill({ json: { url: `${baseURL}/account?error=access_denied&state=synthetic` } }));
  await page.goto(new URL("/apps?q=tools&cursor=24", baseURL).href);
  await page.getByRole("link", { name: /Account/ }).first().click();
  await page.getByRole("button", { name: "Continue to secure sign-in" }).click();
  await expect(page.getByText("Sign-in did not complete. You can try again.")).toBeVisible();
  await page.getByRole("link", { name: "Return to catalog results" }).click();
  await expect(page).toHaveURL(/\/apps\?q=tools&cursor=24#catalog$/);
  expect(completed).toBe(0);
});
