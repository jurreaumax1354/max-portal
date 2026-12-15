import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { expect, it } from "vitest";
import { evidenceAnswer } from "../../apps/worker/src/bemax/reasoning/evidence-answer";
import { D1MemoryRepository } from "../../apps/worker/src/bemax/retrieval/d1-repository";
import { evaluatePromotion } from "../../apps/worker/src/governance/learning-gate";
import { DEFAULT_POLICY } from "../../apps/worker/src/governance/safety";
import { ProvenanceRecorder } from "../../max-core/provenance/ProvenanceRecorder";

const { DB: db, TEST_MIGRATIONS } = env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[] };
const clock = Date.parse("2025-06-01T00:00:00Z");
const scopes = [["orchid", "alex", "violet"], ["iris", "alex", "blue"], ["fern", "sam", "green"]] as const;

async function quote(project: string, ownerId: string, id: string, value: string, createdAt: string) {
  const content = `Transit line: ${value}`;
  await db.batch([
    db.prepare("INSERT INTO bemax_messages VALUES(?,?,'user',?,?,NULL)").bind(`msg-${id}`, project, content, createdAt),
    db.prepare("INSERT INTO bemax_messages VALUES(?,?,'assistant','saved',?,?)")
      .bind(`reply-msg-${id}`, project, createdAt, JSON.stringify({ memoriesCreated: [id] })),
  ]);
  await new D1MemoryRepository(db).save({ id, ownerId, type: "evidence", content, label: content, createdAt,
    metadata: { projectId: project, conversationId: project, source: "conversation-consolidation", sourceMessageIds: [`msg-${id}`] } });
}

async function read(project: string, owner: string) {
  const records = await new D1MemoryRepository(db).evidence(owner, project, clock);
  return evidenceAnswer("Transit line", records, 1);
}

// Rebuild the test journal from currently visible inputs, retaining stale dependent receipts.
// MAX-CORE validates reachability; D1 supplies scope, not the journal.
function replay(visible: string[], entity: string) {
  const journal = new ProvenanceRecorder();
  function append(id: string, dependencies: string[]) {
    journal.record({ id, entityId: id, type: "fixture", source: "test", timestamp: clock,
      version: "1", payload: null, dependencies });
  }
  for (const id of visible) append(id, []);
  append("review", ["dissent"]);
  append("comparison", ["review", "orchid"]);
  append("audit", ["review"]);
  const delivered: string[] = [];
  const { valid } = journal.verify(entity, (_, event) => delivered.push(event.id));
  return { valid, delivered };
}

it("isolates dissent, invalidates both dependent branches and restores the clean scoped answer", async () => {
  await applyD1Migrations(db, TEST_MIGRATIONS);
  for (const [project, owner, value] of scopes) {
    await db.batch([
      db.prepare("INSERT INTO orchestration_projects VALUES(?,?,'max-media','queued',?,NULL,?,?,?,'2025-01-01','2025-01-01')")
        .bind(project, project, owner, project, project, project),
      db.prepare("INSERT INTO orchestration_max_layer VALUES(?,'max-layer-discovery-v1','sample','auto')").bind(project),
      db.prepare("INSERT INTO bemax_conversations VALUES(?,?,'sample','2025-01-01','2025-01-01')").bind(project, owner),
      db.prepare("INSERT INTO bemax_conversation_projects VALUES(?,?)").bind(project, project),
    ]);
    await quote(project, owner, project, value, "2025-01-01T00:00:00Z");
  }
  const snapshot = () => Promise.all(scopes.map(([project, owner]) => read(project, owner)));
  const before = await snapshot();
  for (const [i, [project, , value]] of scopes.entries()) {
    expect(before[i]).toMatchObject({ status: "verified", attribution: [project], excluded: [] });
    expect(before[i]!.response).toContain(`Transit line: ${value}`);
  }
  expect(await read("orchid", "sam")).toMatchObject({ status: "insufficient", evidence: [], excluded: [], attribution: [] });

  await quote("orchid", "alex", "dissent", "amber", "2025-02-01T00:00:00Z");
  const [conflict, ...untouched] = await snapshot();
  expect(untouched).toEqual(before.slice(1));
  expect(conflict).toMatchObject({ status: "conflicting", abstained: true, attribution: [], memoriesUsed: [],
    evidence: [{ id: "dissent", status: "conflicting" }], excluded: [{ id: "orchid", status: "conflicting" }] });
  const visible = async () => (await new D1MemoryRepository(db).evidence("alex", "orchid", clock)).map(row => row.evidence.id);
  const branches = ["comparison", "audit"];
  const current = await visible();
  for (const branch of branches) expect(replay(current, branch)).toEqual({ valid: true, delivered: [branch] });

  // Simulate withdrawal in the isolated fixture. The original message remains, but cannot supply a node.
  await db.prepare("DELETE FROM bemax_memory_nodes WHERE owner_id='alex' AND id='dissent'").run();
  const restored = await visible();
  expect(restored).toEqual(["orchid"]);
  for (const branch of branches) expect(replay(restored, branch)).toEqual({ valid: false, delivered: [] });
  expect(replay(restored, "orchid")).toEqual({ valid: true, delivered: ["orchid"] });
  expect(await snapshot()).toEqual(before);

  // Removing scope authority must also deny replay of the previously clean predecessor.
  await db.prepare("DELETE FROM bemax_conversation_projects WHERE project_id='orchid'").run();
  expect(replay(await visible(), "orchid")).toEqual({ valid: false, delivered: [] });
  expect(await read("orchid", "alex")).toMatchObject({ status: "insufficient", evidence: [], excluded: [], attribution: [] });
  expect((await snapshot()).slice(1)).toEqual(before.slice(1));
});

it("rejects missing independent checks, withdrawn evidence and malformed counts under existing policy", () => {
  const record = { confidence: 1, evidenceCount: 2, peerReviewed: true, realityValidated: true };
  for (const [changes, reason] of [
    [{ peerReviewed: false }, "peer_review_required"],
    [{ realityValidated: false }, "reality_validation_required"],
    [{ evidenceCount: 1 }, "insufficient_evidence"],
    [{ evidenceCount: NaN }, "invalid_candidate"],
  ] as const) {
    expect(evaluatePromotion({ ...record, ...changes }, DEFAULT_POLICY)).toEqual({ allowed: false, reasons: [reason] });
  }
});

// Rehearse admission to an isolated evaluation, never transfer or adopt a candidate.
it("requires matching contributor, reviewer, recipient and bilateral grant receipts for the exact version", () => {
  const claim = { contributor: "research-icv", recipient: "analysis-icv", from: "orchid", to: "iris",
    purpose: "compare", version: "v1", digest: "fixture-a" };
  const grant = { ...claim, expires: clock + 1, withdrawn: false };
  const review = { reviewer: "review-icv", version: claim.version, digest: claim.digest, corroborated: true };
  const authorities = ["source", "recipient", "Governor"];
  const eligible = (grants: (typeof grant & { authority: string })[], verdict = review) => {
    const policy = evaluatePromotion({ confidence: 1, evidenceCount: 2,
      peerReviewed: ![claim.contributor, claim.recipient].includes(verdict.reviewer) && !!verdict.reviewer.trim(),
      realityValidated: verdict.corroborated }, DEFAULT_POLICY);
    return policy.allowed && verdict.version === claim.version && verdict.digest === claim.digest &&
      grants.length === authorities.length && authorities.every(role => grants.some(g => g.authority === role)) &&
      grants.every(item => !item.withdrawn && item.expires > clock &&
        Object.entries(claim).every(([key, value]) => item[key as keyof typeof claim] === value));
  };
  const receipts = authorities.map(authority => ({ ...grant, authority }));
  expect(eligible(receipts)).toBe(true);
  for (const index of [0, 1, 2]) {
    expect(eligible(receipts.filter((_, i) => i !== index))).toBe(false);
    for (const change of [{ authority: "unknown" }, { withdrawn: true }, { expires: clock }, { digest: "other" }, { recipient: "writer-icv" },
      { to: "fern" }, { purpose: "publish" }, { contributor: "other" }, { version: "v2" }]) {
      expect(eligible(receipts.map((item, i) => i === index ? { ...item, ...change } : item))).toBe(false);
    }
  }
  for (const change of [{ reviewer: claim.contributor }, { reviewer: claim.recipient }, { corroborated: false }, { digest: "other" }])
    expect(eligible(receipts, { ...review, ...change })).toBe(false);
});
