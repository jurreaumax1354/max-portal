import { commandFields, SYNTHETIC, terminalAfter, type Concept } from "./terminal";

export const rubric = Object.freeze({
  id: "terminal-recognition/1",
  evaluator: "chess.js-1.4/terminal-state/1",
  criterion: "Classify the recorded legal move as checkmate, stalemate or ongoing.",
} as const);

const exercises = Object.freeze({
  "assessment-mate/1": Object.freeze({
    fen: "k7/2Q5/1K6/8/8/8/8/8 w - - 0 1", move: "Qb7#", expected: "checkmate",
  }),
  "assessment-stalemate/1": Object.freeze({
    fen: "k7/8/2K5/1Q6/8/8/8/8 w - - 0 1", move: "Qb6", expected: "stalemate",
  }),
} as const);

export type AssessmentSubmission = Readonly<{
  kind: "assessment-submission"; classification: typeof SYNTHETIC; submissionId: string;
  exerciseId: string; rubricId: typeof rubric.id; answer: Concept | "ongoing";
}>;

export type AssessmentRecord = Readonly<{
  kind: "assessment-record"; classification: typeof SYNTHETIC; submissionId: string;
  exerciseId: keyof typeof exercises; rubricId: typeof rubric.id; evaluator: typeof rubric.evaluator;
  outcome: "pass" | "fail"; expected: Concept; answer: AssessmentSubmission["answer"];
  eligibility: "eligible-synthetic" | "already-eligible" | "not-eligible";
}>;

export type AssessmentResponse =
  | Readonly<{ status: "invalid"; reason: "submission" | "unknown-exercise" | "conflicting-id" | "invalid-rubric" }>
  | Readonly<{ status: "duplicate"; record: AssessmentRecord }>
  | Readonly<{ status: "recorded"; record: AssessmentRecord }>;

export function assessmentExercise(id: string) {
  if (!isExercise(id)) return undefined;
  const { fen, move } = exercises[id];
  return Object.freeze({ id, fen, move, rubricId: rubric.id, classification: SYNTHETIC });
}

function isExercise(id: string): id is keyof typeof exercises {
  return Object.hasOwn(exercises, id);
}

/** One isolated synthetic subject per instance. No read/write port for awards, accounts or games. */
export function createSyntheticAssessment() {
  const receipts = new Map<string, AssessmentRecord>();
  const eligible = new Set<keyof typeof exercises>();

  function submit(input: AssessmentSubmission): AssessmentResponse {
    if (!commandFields(input, ["kind", "classification", "submissionId", "exerciseId", "rubricId", "answer"]) ||
        input.kind !== "assessment-submission" || input.classification !== SYNTHETIC ||
        typeof input.submissionId !== "string" || !/^[a-z0-9-]{1,64}$/.test(input.submissionId) ||
        typeof input.exerciseId !== "string" ||
        (input.answer !== "checkmate" && input.answer !== "stalemate" && input.answer !== "ongoing")) {
      return { status: "invalid", reason: "submission" };
    }
    if (input.rubricId !== rubric.id) return { status: "invalid", reason: "invalid-rubric" };
    if (!isExercise(input.exerciseId)) return { status: "invalid", reason: "unknown-exercise" };
    const prior = receipts.get(input.submissionId);
    if (prior) {
      return prior.exerciseId === input.exerciseId && prior.answer === input.answer
        ? { status: "duplicate", record: prior }
        : { status: "invalid", reason: "conflicting-id" };
    }
    const item = exercises[input.exerciseId];
    const observed = terminalAfter(item.fen, item.move);
    if (observed !== item.expected) return { status: "invalid", reason: "invalid-rubric" };
    const pass = input.answer === observed;
    const eligibility = !pass ? "not-eligible" : eligible.has(input.exerciseId) ? "already-eligible" : "eligible-synthetic";
    const record = Object.freeze({
      kind: "assessment-record", classification: SYNTHETIC, submissionId: input.submissionId,
      exerciseId: input.exerciseId, rubricId: rubric.id, evaluator: rubric.evaluator,
      outcome: pass ? "pass" : "fail", expected: observed, answer: input.answer, eligibility,
    } as const);
    receipts.set(input.submissionId, record);
    if (pass) eligible.add(input.exerciseId);
    return { status: "recorded", record };
  }

  return Object.freeze({ submit, records: () => Object.freeze([...receipts.values()]) });
}
