import { Chess } from "chess.js";
import { describe, expect, test } from "vitest";
import { evaluatePractice, readSyntheticReplayFact, recommend, selectPracticeExercise } from "../journey/coaching";
import { assessmentExercise, createSyntheticAssessment, rubric, type AssessmentSubmission } from "../journey/progression";

const submission = {
  kind: "assessment-submission", classification: "SYNTHETIC", submissionId: "a1",
  exerciseId: "assessment-mate/1", rubricId: rubric.id, answer: "checkmate",
} as const satisfies AssessmentSubmission;

describe("MY GM JOURNEY synthetic slice", () => {
  test("derives a recommendation from the exact pinned replay and selects a practice exercise", () => {
    const fact = readSyntheticReplayFact();
    expect(fact).toMatchObject({ sourceId: "journey-fixture-fools-mate", revision: 1, ply: 4, san: "Qh4#" });
    const response = recommend(fact);
    expect(response).toMatchObject({ ok: true, recommendation: { provenance: { fact }, concept: "checkmate" } });
    if (!response.ok) throw Error("No recommendation");
    expect(selectPracticeExercise(response.recommendation.exerciseId)).toMatchObject({ kind: "practice-exercise" });
    expect(selectPracticeExercise("unknown")).toBeUndefined();
  });

  test("rejects changed source, revision, ply, move and positions without altering replay", () => {
    const original = readSyntheticReplayFact();
    const snapshot = JSON.stringify(original);
    for (const patch of [{ sourceId: "other" }, { revision: 2 }, { ply: 3 }, { san: "Qh4" },
      { before: original.after }, { after: original.before }]) {
      expect(recommend({ ...original, ...patch })).toEqual({ ok: false, reason: "unverified-source" });
    }
    expect(Object.isFrozen(original)).toBe(true);
    expect(JSON.stringify(readSyntheticReplayFact())).toBe(snapshot);
  });

  test("checks correct, incorrect and illegal formative attempts without eligibility", () => {
    const practice = { kind: "practice-attempt", exerciseId: "practice-mate/1" } as const;
    expect(evaluatePractice({ ...practice, answer: "Qg7#" })).toMatchObject({ outcome: "met", observed: "checkmate" });
    expect(evaluatePractice({ ...practice, answer: "Qf6+" })).toMatchObject({ outcome: "retry", observed: "ongoing" });
    expect(evaluatePractice({ ...practice, answer: "Qz9" })).toMatchObject({ outcome: "invalid" });
  });

  test.each([
    ["assessment-mate/1", "checkmate", "stalemate"],
    ["assessment-stalemate/1", "stalemate", "checkmate"],
  ] as const)("independently checks the pinned rubric for %s", (exerciseId, correct, wrong) => {
    const d = createSyntheticAssessment();
    const input = { ...submission, exerciseId, answer: correct };
    expect(assessmentExercise(exerciseId)).toMatchObject({ id: exerciseId, rubricId: rubric.id });
    expect(d.submit({ ...input, answer: wrong, submissionId: "wrong" })).toMatchObject({
      status: "recorded", record: { outcome: "fail", eligibility: "not-eligible", expected: correct },
    });
    const result = { status: "recorded", record: { outcome: "pass", eligibility: "eligible-synthetic",
      expected: correct, classification: "SYNTHETIC", evaluator: rubric.evaluator } };
    expect(d.submit(input)).toMatchObject(result);
    expect(createSyntheticAssessment().submit(input)).toEqual({ status: "recorded", record: d.records()[1] });
    expect(Object.isFrozen(d.records()[1])).toBe(true);
  });

  test("replays identical receipts, rejects conflicting reuse and blocks a second eligibility", () => {
    const d = createSyntheticAssessment();
    d.submit(submission);
    expect(d.submit(submission)).toEqual({ status: "duplicate", record: d.records()[0] });
    expect(d.submit({ ...submission, answer: "ongoing" })).toEqual({ status: "invalid", reason: "conflicting-id" });
    expect(d.records()).toHaveLength(1);
    expect(d.submit({ ...submission, submissionId: "new-id" })).toMatchObject({
      status: "recorded", record: { outcome: "pass", eligibility: "already-eligible" },
    });
  });

  test("rejects malformed and out-of-domain evidence before creating any record", () => {
    const d = createSyntheticAssessment();
    const advice = recommend(readSyntheticReplayFact());
    const feedback = evaluatePractice({ kind: "practice-attempt", exerciseId: "practice-mate/1", answer: "Qg7#" });
    for (const body of [null, {}, { ...submission, actorId: "staff" }, { ...submission, classification: "OFFICIAL" },
      { kind: "practice-completion", completed: true }, { kind: "practice-mark", score: 100 },
      { ...submission, verified: true, score: 100 }, advice.ok && advice.recommendation, feedback]) {
      expect(d.submit(body as AssessmentSubmission)).toMatchObject({ status: "invalid" });
    }
    expect(d.submit({ ...submission, exerciseId: "practice-mate/1" })).toMatchObject({ reason: "unknown-exercise" });
    expect(d.submit({ ...submission, rubricId: "older" } as unknown as AssessmentSubmission)).toMatchObject({ reason: "invalid-rubric" });
    expect(d.records()).toEqual([]);
  });

  test("services leave independent live board and original evidence unchanged and expose no issuing operations", () => {
    const arena = new Chess();
    arena.move("d4");
    const original = arena.pgn();
    const fact = readSyntheticReplayFact();
    const source = JSON.stringify(fact);
    const coaching = recommend(fact);
    const d = createSyntheticAssessment();
    d.submit(submission);
    expect(arena.pgn()).toBe(original);
    expect(JSON.stringify(fact)).toBe(source);
    expect(coaching).not.toHaveProperty("eligibility");
    expect(Object.keys(d).sort()).toEqual(["records", "submit"]);
    expect(d.records()[0]).not.toHaveProperty("award");
  });
});

// Compile-only negative examples; Vitest does not invoke this function.
function contractBoundary(d: ReturnType<typeof createSyntheticAssessment>, fact: ReturnType<typeof readSyntheticReplayFact>) {
  const advice = recommend(fact);
  // @ts-expect-error Source evidence is readonly.
  fact.after = "modified";
  // @ts-expect-error Advice is not an assessment command.
  if (advice.ok) d.submit(advice.recommendation);
  // @ts-expect-error Practice feedback is not an assessment command.
  d.submit(evaluatePractice({ kind: "practice-attempt", exerciseId: "practice-mate/1", answer: "Qg7#" }));
  // @ts-expect-error There is no official title writer.
  d.awardTitle("GM");
}
void contractBoundary;
