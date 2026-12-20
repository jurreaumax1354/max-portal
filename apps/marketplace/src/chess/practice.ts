export type PracticeDepth = 1 | 2;

export function isPracticeDepth(value: unknown): value is PracticeDepth {
  return value === 1 || value === 2;
}

export type PracticeIdentity = { requestId: number; generation: number };

export function hasPracticeIdentity(data: unknown): data is PracticeIdentity {
  if (!data || typeof data !== "object") return false;
  const { requestId, generation } = data as Partial<PracticeIdentity>;
  return typeof requestId === "number" && Number.isSafeInteger(requestId) && requestId > 0 &&
    typeof generation === "number" && Number.isSafeInteger(generation) && generation >= 0;
}

// A new Arena mount can start at the same FEN and generation as the previous one.
let requestSequence = 0;

export function nextPracticeRequestId(): number {
  return ++requestSequence;
}

export function readPracticeReply(data: unknown, expected: PracticeIdentity):
  { kind: "stale" | "malformed" } | { kind: "current"; san: string | null } {
  if (!hasPracticeIdentity(data)) return { kind: "malformed" };
  if (data.requestId !== expected.requestId || data.generation !== expected.generation) return { kind: "stale" };
  const { san } = data as PracticeIdentity & { san?: unknown };
  return typeof san === "string" || san === null ? { kind: "current", san } : { kind: "malformed" };
}
