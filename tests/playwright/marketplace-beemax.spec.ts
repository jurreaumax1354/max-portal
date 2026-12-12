import { expect, test } from "./fixtures";

test("opens Marketplace from BEEMAX and keeps BEEMAX available on the operations page", async ({ page, baseURL }) => {
  await page.goto(new URL("/portal/bemax", baseURL).toString());
  await page.getByLabel("Ask BEEMAX").fill("Open Marketplace");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page).toHaveURL(/\/portal\/marketplace$/);
  await expect(page.getByRole("heading", { name: /Made\. Released\. Discovered/ })).toBeVisible();
  const storefront = page.getByRole("link", { name: /Open Marketplace storefront/ });
  await expect(storefront).toHaveAttribute("href", "https://market-place.maxjurrreau1350.workers.dev/");
  await expect(storefront).toHaveAttribute("target", "_blank");
  const panel = page.getByRole("complementary", { name: "BE-MAX intelligence companion" });
  await expect(panel.getByText("Workspace: Marketplace operations")).toBeVisible();
  await expect(panel.getByRole("checkbox", { name: "Include workspace name in chat" })).not.toBeChecked();
  await panel.getByLabel("Ask BEEMAX").fill("Help me plan a Marketplace release");
  await panel.getByRole("button", { name: "Collapse BE-MAX" }).click();
  await expect(panel).toBeHidden();
  await page.getByRole("button", { name: "Ask BE-MAX", exact: true }).click();
  await expect(panel.getByLabel("Ask BEEMAX")).toHaveValue("Help me plan a Marketplace release");
});
