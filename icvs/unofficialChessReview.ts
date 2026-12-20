import { verifyMatch } from "../apps/marketplace/src/chess/detachedMatch";

// Only the two local fixtures are admitted. Never accept a browser-supplied digest.
const fixtureDigest = "f3e5cfdc7b1adaa28083bef1901688bb265d316d9cbeb463ecb121617955a9f6";
const pins = {
  A: fixtureDigest,
  B: "ed6f7536ccb43c48d2cd616af95ec77feb8d076a9ef0a527a989ac2f73b1bcac",
};
type State = "PENDING_REVIEW" | "IN_REVIEW" | "REVIEWED_UNOFFICIAL" | "REVIEW_REJECTED" | "REVIEW_BLOCKED";
type Action = "start" | "review" | "reject" | "block" | "reopen";
const transitions: Record<State, Partial<Record<Action, State>>> = {
  PENDING_REVIEW: { start: "IN_REVIEW" },
  IN_REVIEW: { review: "REVIEWED_UNOFFICIAL", reject: "REVIEW_REJECTED", block: "REVIEW_BLOCKED" },
  REVIEWED_UNOFFICIAL: { reopen: "IN_REVIEW" },
  REVIEW_REJECTED: { reopen: "IN_REVIEW" },
  REVIEW_BLOCKED: { reopen: "IN_REVIEW" },
};

type Receipt = Readonly<{
  reviewId: string; matchId: string; recordId: string; analysisId: string;
  action: Action; previous: State; next: State; at: string; reason: string;
  reviewer: string | null; provenance: "VERIFIED_SOURCE"; classification: "synthetic-unofficial";
}>;

// In-memory rehearsal receipts only, scoped to the current staff workspace.
export async function openUnofficialReview(text: string, reviewer: string | null) {
  if (reviewer !== null) throw Error("Reviewer assignment unavailable in rehearsal");
  const desk = await openReviewCase("A", text);
  // Compatibility for the original synchronous single-record rehearsal.
  return { read: desk.read, act: (action: Action, reason: string) => desk.submit(desk.read(), action, reason) };
}

type Source = Awaited<ReturnType<typeof verifyMatch>>;
type Analysis = ReturnType<Source["analyse"]>;
type Audit = { version: 1; reviewId: string; analysis: Analysis; history: Receipt[] };

async function loadSource(key: keyof typeof pins, text: string) {
  if (!Object.hasOwn(pins, key)) throw Error("REJECTED");
  const source = await verifyMatch(text, pins[key]);
  if (source.snapshot.status !== "completed") throw Error("REJECTED");
  return source;
}

export async function openReviewCase(key: keyof typeof pins, text: string) {
  const source = await loadSource(key, text);
  return reviewDesk(source, source.analyse(), crypto.randomUUID());
}

function iso(value: string) {
  return typeof value === "string" && new Date(value).toISOString() === value;
}

function uuid(value: string) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}

async function auditDigest(text: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

// An independent checkpoint from the trusted synthetic harness is required.
// Never take the expected digest from the proposed audit payload.
export async function restoreReviewCase(key: keyof typeof pins, text: string, audit: string, expectedDigest: string) {
  if (!expectedDigest || await auditDigest(audit) !== expectedDigest) throw Error("Audit checksum mismatch");
  const source = await loadSource(key, text);
  const data: Audit = JSON.parse(audit);
  if (data.version !== 1 || !uuid(data.reviewId) || !Array.isArray(data.history) ||
      !uuid(data.analysis?.id) || !iso(data.analysis.createdAt)) throw Error("Invalid audit envelope");
  const derived = source.analyse();
  const analysis = Object.freeze({ ...derived, id: data.analysis.id, createdAt: data.analysis.createdAt });
  if (JSON.stringify(analysis) !== JSON.stringify(data.analysis)) throw Error("Invalid audit analysis");
  return reviewDesk(source, analysis, data.reviewId, data.history);
}

function reviewDesk(source: Source, analysis: Analysis, reviewId: string, saved: Receipt[] = []) {
  const reviewer = null;
  const history: Receipt[] = [];
  let state: State = "PENDING_REVIEW";
  const views = new WeakSet<object>();

  function append(action: Action, reason: string, at: string, original?: Receipt) {
    const allowed = transitions[state];
    const next = Object.hasOwn(allowed, action) && allowed[action];
    if (!next || typeof reason !== "string" || !reason.trim() || reason.length > 500 || !iso(at))
      throw Error("Invalid review transition or finding");
    const receipt = Object.freeze({
      reviewId, reviewer, matchId: source.snapshot.matchId, recordId: source.recordId,
      analysisId: analysis.id, provenance: source.status, classification: source.classification,
      previous: state, next, action, reason: reason.trim(), at,
    });
    if (original && JSON.stringify(original) !== JSON.stringify(receipt))
      throw Error("Invalid audit receipt lineage");
    history.push(receipt);
    state = next;
  }

  for (const receipt of saved) append(receipt.action, receipt.reason, receipt.at, receipt);

  function read() {
    const view = Object.freeze({ reviewId, reviewer, source, analysis, state, actions: Object.keys(transitions[state]) as Action[],
      revision: history.length, history: history.slice() });
    views.add(view);
    return view;
  }
  return {
    read,
    async checkpoint() {
      const text = JSON.stringify({ version: 1, reviewId, analysis, history } satisfies Audit);
      return Object.freeze({ text, digest: await auditDigest(text) });
    },
    submit(view: ReturnType<typeof read>, action: Action, reason: string) {
      if (!views.has(view) || view.revision !== history.length) throw Error("Stale or unrelated review");
      append(action, reason, new Date().toISOString());
      return read();
    },
  };
}
