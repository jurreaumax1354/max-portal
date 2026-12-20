import { buildEvents } from "../events";
import { readStudy } from "../study";
import { commandFields, SYNTHETIC, terminalAfter, type Concept } from "./terminal";

const source = Object.freeze({
  id: "journey-fixture-fools-mate", revision: 1, method: "chess.js-replay/1",
  pgn: "1. f3 e5 2. g4 Qh4# 0-1", recordedAt: "2026-12-20T00:00:00.000Z",
} as const);

export type ReplayFact = Readonly<{
  kind: "replay-fact"; classification: typeof SYNTHETIC; sourceId: string;
  revision: number; ply: number; before: string; after: string; san: string;
}>;

export function readSyntheticReplayFact(): ReplayFact {
  const game = readStudy(source.pgn, "PGN");
  const event = buildEvents(game.history({ verbose: true }), source.id).at(-1);
  if (!event || !game.isCheckmate()) throw new Error("Invalid synthetic replay fixture");
  return Object.freeze({
    kind: "replay-fact", classification: SYNTHETIC, sourceId: source.id,
    revision: source.revision, ply: event.ply, before: event.before, after: event.after, san: event.san,
  });
}

const exercise = Object.freeze({
  kind: "practice-exercise", classification: SYNTHETIC, id: "practice-mate/1",
  concept: "checkmate" satisfies Concept, fen: "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1",
  criterion: "Give check and leave no legal reply.",
} as const);

export function recommend(fact: ReplayFact) {
  const verified = readSyntheticReplayFact();
  const candidate: unknown = fact;
  if (!commandFields(candidate, Object.keys(verified)) ||
      Object.entries(verified).some(([key, value]) => candidate[key] !== value)) {
    return { ok: false, reason: "unverified-source" } as const;
  }
  const provenance = Object.freeze({ sourceId: source.id, revision: source.revision,
    ply: verified.ply, method: source.method, recordedAt: source.recordedAt, fact: verified });
  return { ok: true, recommendation: Object.freeze({
    kind: "coaching-recommendation", classification: SYNTHETIC, id: "coaching-fools-mate/1",
    provenance, concept: exercise.concept, exerciseId: exercise.id,
    interpretation: "Qh4 gives check, and White has no legal reply.",
    reason: "Practice identifying the two conditions that made this move checkmate.",
  } as const) } as const;
}

export function selectPracticeExercise(id: string) {
  return id === exercise.id ? exercise : undefined;
}

export type PracticeAttempt = Readonly<{ kind: "practice-attempt"; exerciseId: string; answer: string }>;

export function evaluatePractice(attempt: PracticeAttempt) {
  const valid = commandFields(attempt, ["kind", "exerciseId", "answer"]) &&
    attempt.kind === "practice-attempt" && attempt.exerciseId === exercise.id &&
    typeof attempt.answer === "string" && attempt.answer.length <= 8;
  const observed = valid ? terminalAfter(exercise.fen, attempt.answer) : "illegal";
  return Object.freeze({
    kind: "practice-feedback", classification: SYNTHETIC, exerciseId: exercise.id,
    outcome: observed === "illegal" ? "invalid" : observed === exercise.concept ? "met" : "retry",
    observed, criterion: exercise.criterion,
  } as const);
}
