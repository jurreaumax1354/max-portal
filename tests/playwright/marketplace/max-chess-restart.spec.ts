import { createHash } from "node:crypto";
import { expect, test } from "../fixtures";

test("Portal review can be reconstructed in a new runtime only from a supplied synthetic checkpoint", async ({ page }) => {
  await page.route("**/api/bemax/conversations", route => route.request().method() === "GET"
    ? route.fulfill({ json: [] }) : route.continue());
  await page.goto("http://localhost:5173/portal/domains/max-chess");
  const review = page.getByRole("region", { name: "Unofficial result review" });
  await review.getByRole("button", { name: "Open synthetic record" }).click();
  await review.getByLabel("Finding or issue").fill("Ephemeral UI finding");
  await review.getByRole("button", { name: "Begin review" }).click();
  await expect(review.getByRole("status")).toContainText("IN_REVIEW");
  const url = "/@fs" + process.cwd() + "/icvs/unofficialChessReview.ts";
  const records = await page.evaluate(async path => {
    const { openReviewCase } = await import(path) as typeof import("../../../icvs/unofficialChessReview");
    return Promise.all((["A", "B"] as const).map(async key => {
      const fixture = key === "A" ? "unofficialMatch" : "unofficialMatchB";
      const text = await (await fetch("/src/pages/" + fixture + ".json")).text();
      const desk = await openReviewCase(key, text);
      desk.submit(desk.read(), "start", "Archived finding " + key);
      desk.submit(desk.read(), "review", "Archived decision " + key);
      desk.submit(desk.read(), "reopen", "Archived reopening " + key);
      return { key, text, saved: await desk.checkpoint() };
    }));
  }, url);
  await page.reload();
  await review.getByRole("button", { name: "Open synthetic record" }).click();
  await expect(review.getByRole("status")).toContainText("PENDING_REVIEW");
  await expect(review).not.toContainText("Ephemeral UI finding");
  for (const record of records) {
    const expected = createHash("sha256").update(record.saved.text).digest("hex");
    expect(expected).toBe(record.saved.digest);
    const result = await page.evaluate(async ({ url, record, expected }) => {
      const { restoreReviewCase } = await import(url) as typeof import("../../../icvs/unofficialChessReview");
      const desk = await restoreReviewCase(record.key, record.text, record.saved.text, expected);
      const before = await desk.checkpoint();
      const view = desk.read();
      const after = desk.submit(view, "block", "New case finding");
      return { before, oldState: view.state, newState: after.state, history: after.history.map(entry => entry.reason) };
    }, { url, record, expected });
    expect(result.before).toEqual(record.saved);
    expect(result.oldState).toBe("IN_REVIEW");
    expect(result.newState).toBe("REVIEW_BLOCKED");
    expect(result.history).toEqual([
      "Archived finding " + record.key, "Archived decision " + record.key,
      "Archived reopening " + record.key, "New case finding",
    ]);
  }
});
