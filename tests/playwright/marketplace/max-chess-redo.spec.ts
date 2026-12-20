import { expect, test } from "../fixtures";

test("local redo reapplies a move and drops the old line after an alternate move", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  const b = (name: string) => page.getByRole("button", { name, exact: true });
  await b("2D").click();
  await b("e2 white p").click();
  await b("e5 empty").click();
  await expect(b("e2 white p")).toBeVisible();
  await b("e2 white p").click();
  await b("e4 empty").click();
  await b("Undo").click();
  await b("Redo").click();
  await expect(b("e4 white p")).toBeVisible();
  await b("Undo").click();
  await b("d2 white p").click();
  await b("d4 empty").click();
  await expect(b("Redo")).toBeDisabled();
  await page.reload();
  await b("2D").click();
  await expect(b("d4 white p")).toBeVisible();
  await expect(b("Redo")).toBeDisabled();
});

test("study redo keeps underpromotion and cannot leak into the live line", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  const b = (name: string) => page.getByRole("button", { name, exact: true });
  await b("2D").click();
  await page.getByText("Import a game or position", { exact: true }).click();
  await page.getByLabel("Record type").selectOption("FEN");
  await page.getByLabel("Arena record").fill("7k/P7/8/8/8/8/8/4K3 w - - 0 1");
  await b("Open study").click();
  await page.getByLabel("Promote pawns to").selectOption("r");
  await b("a7 white p").click();
  await b("a8 empty").click();
  await b("Undo").click();
  await page.getByLabel("Promote pawns to").selectOption("n");
  await b("Redo").click();
  await expect(b("a8 white r")).toBeVisible();
  await b("Undo").click();
  page.once("dialog", dialog => dialog.accept());
  await b("Resume original game").click();
  await expect(b("Redo")).toBeDisabled();
  await expect(b("e2 white p")).toBeVisible();
});
