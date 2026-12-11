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
