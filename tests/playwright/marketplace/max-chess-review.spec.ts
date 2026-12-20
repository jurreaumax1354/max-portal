import { expect, test } from "../fixtures";

test("staff findings survive closing and reopening the unofficial record without side effects", async ({ page }) => {
  // Settle the unrelated Portal sidebar read before measuring review traffic.
  await page.route("**/api/bemax/conversations", route => route.request().method() === "GET"
    ? route.fulfill({ json: [] }) : route.continue());
  await page.goto("http://localhost:5173/portal/domains/max-chess");
  const review = page.getByRole("region", { name: "Unofficial result review" });
  const open = review.getByRole("button", { name: "Open synthetic record" });
  await expect(open).toBeVisible();
  const requests: string[] = [];
  page.on("request", request => requests.push(request.url()));
  const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  const before = await storage();
  await open.click();
  await expect(review).toContainText("VERIFIED_SOURCE");
  await expect(review).toContainText("assignment pending");
  await expect(review).toContainText("through ply 4");
  const moves = review.getByRole("list", { name: "Accepted moves" });
  await expect(moves.locator("li")).toHaveCount(4);
  await expect(moves).toContainText("Indigo · Qh4#");
  const evidence = () => review.evaluate(node => node.querySelector("details")!.innerText.split("Review ·")[0]);
  const original = await evidence();
  for (const [button, note, state] of [
    ["Begin review", "Check final position", "IN_REVIEW"],
    ["Flag a blocker", "Check side", "REVIEW_BLOCKED"],
    ["Reopen review", "Indigo plays Black", "IN_REVIEW"],
    ["Mark reviewed · unofficial", "Synthetic mate only", "REVIEWED_UNOFFICIAL"],
  ]) {
    const action = review.getByRole("button", { name: button });
    await expect(action).toBeDisabled();
    await review.getByLabel("Finding or issue").fill(note);
    await action.click();
    await expect(review.getByRole("status")).toContainText(state);
  }
  await review.locator("summary").click();
  await review.locator("summary").click();
  await expect(review.getByRole("list", { name: "Review audit" }).locator("li")).toHaveCount(4);
  await expect(review).toContainText("Synthetic mate only");
  expect(await evidence()).toBe(original);
  expect(await storage()).toBe(before);
  expect(requests).toEqual([]);
});

test("an active customer game stays separate from staff review and analysis", async ({ page, baseURL, context }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await page.getByRole("button", { name: "e2 white p", exact: true }).click();
  await page.getByRole("button", { name: "e4 empty", exact: true }).click();
  const draft = () => page.evaluate(() => sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn"));
  await expect.poll(draft).toContain("e4");
  const before = await draft();
  const staff = await context.newPage();
  try {
    await staff.goto("http://localhost:5173/portal/domains/max-chess");
    await staff.getByRole("button", { name: "Open synthetic record" }).click();
    await staff.getByLabel("Finding or issue").fill("Inspect synthetic result");
    await staff.getByRole("button", { name: "Begin review" }).click();
    await staff.getByLabel("Finding or issue").fill("Reject rehearsal");
    await staff.getByRole("button", { name: "Reject review" }).click();
    await expect(staff.getByText(/REVIEW_REJECTED · Reviewer/)).toBeVisible();
    expect(await draft()).toEqual(before);
    await expect(page.getByText(/Unofficial result review|Open synthetic record|Reject rehearsal/)).toHaveCount(0);
  } finally {
    await staff.close();
  }
});
