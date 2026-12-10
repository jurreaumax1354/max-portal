import { expect, test } from "../fixtures";

test("uses tournament square colors in 2D and exposes 3D rotation controls", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).toString());
  await page.getByRole("button", { name: "New game" }).click();
  await page.getByRole("button", { name: "2D", exact: true }).click();
  const board = page.getByRole("group", { name: "Chess board" });
  const squares = board.getByRole("button");
  await expect(squares).toHaveCount(64);
  await expect(board.getByRole("button", { name: /^a1 / })).toHaveClass(/dark/);
  const boxes = await squares.evaluateAll((elements) => elements.map((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  }));
  expect(new Set(boxes.map((box) => Math.round(box.x))).size).toBe(8);
  expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(8);
  expect(Math.abs(boxes[0]!.width - boxes[0]!.height)).toBeLessThan(1);
  await board.getByRole("button", { name: "e2 white p" }).click();
  await board.getByRole("button", { name: "e4 empty" }).click();
  await expect(board.getByRole("button", { name: "e4 white p" })).toBeVisible();
  await page.getByRole("button", { name: "3D", exact: true }).click();
  await expect(page.getByRole("button", { name: "Rotate board left" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Rotate board right" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset 3D board view" })).toBeVisible();
});
