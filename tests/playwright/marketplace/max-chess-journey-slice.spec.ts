import { expect, test } from "../fixtures";

test("synthetic coaching and assessment leave the Arena draft, storage and APIs untouched", async ({ page, baseURL }) => {
  await page.goto(new URL("/max-chess", baseURL).href);
  const arena = page.getByRole("region", { name: "Chess game", exact: true });
  await arena.getByRole("button", { name: "2D", exact: true }).click();
  const board = arena.getByRole("group", { name: "Chess board", exact: true });
  await board.getByLabel("e2 white p").press("Enter");
  await board.getByLabel("e4 empty").press("Space");
  await expect(board.getByLabel("e4 white p")).toBeVisible();
  const requests: string[] = [];
  page.on("request", request => {
    if (["fetch", "xhr", "websocket"].includes(request.resourceType())) requests.push(request.url());
  });
  const result = await page.evaluate(async ({ coach, progression }) => {
    const snapshot = () => JSON.stringify([Object.entries(sessionStorage).sort(), Object.entries(localStorage).sort()]);
    const before = snapshot();
    // Test-only imports of actual local Vite modules; no product route or controls.
    const c = await import(coach) as typeof import("../../../apps/marketplace/src/chess/journey/coaching");
    const d = await import(progression) as typeof import("../../../apps/marketplace/src/chess/journey/progression");
    const fact = c.readSyntheticReplayFact();
    const replay = JSON.stringify(fact);
    const advice = c.recommend(fact);
    if (!advice.ok) throw Error("Missing synthetic recommendation");
    const exercise = c.selectPracticeExercise(advice.recommendation.exerciseId);
    if (!exercise) throw Error("Missing synthetic exercise");
    const practice = c.evaluatePractice({ kind: "practice-attempt", exerciseId: exercise.id, answer: "Qg7#" });
    const assessment = d.createSyntheticAssessment();
    const input = { kind: "assessment-submission", classification: "SYNTHETIC", submissionId: "browser-1",
      exerciseId: "assessment-stalemate/1", rubricId: d.rubric.id, answer: "stalemate" } as const;
    return { before, after: (() => {
      const submitted = assessment.submit(input);
      const duplicate = assessment.submit(input);
      return { submitted, duplicate, storage: snapshot(), replay: JSON.stringify(fact), count: assessment.records().length };
    })(), replay, practice };
  }, { coach: "/src/chess/journey/coaching.ts", progression: "/src/chess/journey/progression.ts" });
  expect(result.practice).toMatchObject({ outcome: "met" });
  expect(result.after.submitted).toMatchObject({ status: "recorded", record: { eligibility: "eligible-synthetic" } });
  expect(result.after.duplicate.status).toBe("duplicate");
  expect(result.after.count).toBe(1);
  expect(result.after.replay).toBe(result.replay);
  expect(result.after.storage).toBe(result.before);
  expect(requests).toEqual([]);
  await expect(board.getByLabel("e4 white p")).toBeVisible();
});
