import { expect, test } from "../fixtures";

test("two staff cases retain separate histories while a customer draft stays intact", async ({ page, context, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  await page.getByRole("button", { name: "2D", exact: true }).click();
  await page.getByRole("button", { name: "e2 white p", exact: true }).click();
  await page.getByRole("button", { name: "e4 empty", exact: true }).click();
  const draft = () => page.evaluate(() => sessionStorage.getItem("max-draft-v1:marketplace-tab:chess-game-pgn"));
  await expect.poll(draft).toContain("e4");
  const before = await draft();
  const staff = await context.newPage();
  try {
    // Settle the unrelated Portal sidebar read before measuring review traffic.
    await staff.route("**/api/bemax/conversations", route => route.request().method() === "GET"
      ? route.fulfill({ json: [] }) : route.continue());
    await staff.goto("http://localhost:5173/portal/domains/max-chess");
    const desk = staff.getByRole("region", { name: "Unofficial result review" });
    await desk.getByText("Open synthetic record").click();
    const picker = desk.getByLabel("Review case");
    await expect(picker).toBeVisible();
    const requests: string[] = [];
    staff.on("request", req => requests.push(req.url()));
    const storage = () => staff.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    const start = await storage();
    const act = async (label: string, finding: string) => {
      await desk.getByLabel("Finding or issue").fill(finding);
      await desk.getByRole("button", { name: label }).click();
    };
    const digest = await desk.locator("code").innerText();
    await act("Begin review", "A-only");
    await act("Mark reviewed", "A decision");
    await desk.getByLabel("Finding or issue").fill("unsaved");
    await picker.selectOption("1");
    await expect(desk.getByLabel("Finding or issue")).toHaveValue("");
    await expect(desk.locator("code")).not.toHaveText(digest);
    await expect(desk.getByRole("status")).toContainText("PENDING_REVIEW");
    await expect(desk.getByRole("list", { name: "Accepted moves" }).locator("li")).toHaveCount(7);
    await act("Begin review", "B-only");
    await act("Flag a blocker", "B issue");
    await expect(desk).not.toContainText("A-only");
    await picker.selectOption("0");
    await expect(desk.locator("code")).toHaveText(digest);
    await act("Reopen review", "A reopened");
    await expect(desk).not.toContainText("B issue");
    await expect(desk.getByRole("list", { name: "Review audit" }).locator("li")).toHaveCount(3);
    await picker.selectOption("1");
    await expect(desk.getByRole("status")).toContainText("REVIEW_BLOCKED");
    await expect(desk).toContainText("B issue");
    await expect(desk).not.toContainText("A reopened");
    expect(await storage()).toBe(start);
    expect(requests).toEqual([]);
    expect(await draft()).toBe(before);
    await expect(page.getByText(/Review case|A reopened|B issue|Open synthetic record/)).toHaveCount(0);
  } finally {
    await staff.close();
  }
});
