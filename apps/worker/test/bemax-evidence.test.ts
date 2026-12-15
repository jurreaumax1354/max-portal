import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import type { Env } from "../src/types";
import { handleBemaxChat } from "../src/routes/bemax-runtime";
import { ChatTurn } from "../src/bemax/conversation/turn";
import { ConversationRepository } from "../src/bemax/conversation/repository";
import { MemoryGraph } from "../src/bemax/memory-graph/graph";
import { D1MemoryRepository } from "../src/bemax/retrieval/d1-repository";
import { MemoryRetrievalService } from "../src/bemax/retrieval/service";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const db = bindings.DB,
  owner = "governor";
const conversations = new ConversationRepository(db);
let conversationId: string;
beforeAll(async () => {
  await applyD1Migrations(db, bindings.TEST_MIGRATIONS);
  conversationId = (await conversations.create({ ownerId: owner })).id;
});
async function ask(message: string, options: Record<string, unknown> = {}, token = "synthetic-test-token") {
  return handleBemaxChat(
    new Request("https://portal.test/api/bemax/chat", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId, message, ...options }),
    }),
    bindings,
  );
}
async function statement(content: string) {
  const turn = new ChatTurn(db, owner, conversationId, crypto.randomUUID(), null, content, false);
  await turn.begin();
  const result = await turn.complete({ response: "Recorded", memoriesUsed: [], confidence: 0 });
  return result.memoriesCreated![0]!;
}
async function createProject(id: string) {
  await db.batch([
    db.prepare(`INSERT INTO orchestration_projects VALUES(?,?,'max-media','queued',?,NULL,?,?,?,'2025-01-01','2025-01-01')`)
      .bind(id, id, owner, id, id, id),
    db.prepare(`INSERT INTO orchestration_max_layer VALUES(?,'max-layer-discovery-v1','sample','auto')`).bind(id),
  ]);
}
it("traces canonical statements, surfaces disagreement and follows owner corrections without rewriting history", async () => {
  const first = await statement("Meeting venue: Studio Amber.");
  const second = await statement("Meeting venue: Studio Copper.");
  const query = "Evidence: meeting venue";
  expect(await (await ask(query)).json()).toMatchObject({
    status: "conflicting",
    abstained: true,
    attribution: [],
  });
  const graph = new MemoryGraph(db);
  await graph.link(owner, second, first, "corrects");
  const answer = await (await ask(query)).json();
  expect(answer).toMatchObject({
    status: "verified",
    attribution: [second],
    response: expect.stringContaining("Copper"),
    evidence: [expect.objectContaining({ messageId: expect.any(String), conversationId })],
    excluded: [expect.objectContaining({ id: first, status: "historical", supersededBy: [second] })],
  });
  expect(await (await ask(query)).json()).toEqual(answer);
  expect(await conversations.messages(conversationId, owner)).toHaveLength(4);
  expect(await graph.getNode(first, owner)).toMatchObject({ content: "Meeting venue: Studio Amber." });
  const service = new MemoryRetrievalService(new D1MemoryRepository(db));
  expect((await service.retrieveForChat("meeting venue", owner)).map((n) => n.id)).toEqual([second]);
});
it("does not promote metadata, confidence, stale content or a self-declared review", async () => {
  const graph = new MemoryGraph(db);
  for (const [label, metadata, status] of [
    ["claim", { verified: true, reviewId: "forged", confidence: 1 }, "unverified"],
    ["dated", { expiresAt: "2020-01-01T00:00:00Z" }, "unavailable"],
    ["proposal", { kind: "hypothesis" }, "candidate"],
    ["clock", { observedAt: "2999-01-01T00:00:00Z" }, "unavailable"],
  ] as const) {
    await graph.addNode({ ownerId: owner, type: "evidence", label, content: "Not established", metadata });
    expect(await (await ask(`Evidence: ${label}`)).json()).toMatchObject({
      status,
      abstained: true,
      attribution: [],
    });
  }
});
it("separates project access from owner memory and rejects mixed scopes", async () => {
  const other = (await conversations.create({ ownerId: "operator" })).id;
  expect((await ask("status", { conversationId: other, projectId: "p" }, "synthetic-operator-token")).status).toBe(
    403,
  );
  expect((await ask("status", { conversationId: other, evidence: true })).status).toBe(404);
  expect((await ask("status", { projectId: "p", gameId: "g" })).status).toBe(400);
  expect(await (await ask("status", { projectId: "missing" })).json()).toMatchObject({
    status: "unavailable",
    abstained: true,
  });
});
it("includes explicitly scoped conversation-backed memories only in their linked project", async () => {
  const projectId = "conversation-evidence-project";
  const conversation = (await conversations.create({ ownerId: owner })).id;
  const turn = new ChatTurn(db, owner, conversation, crypto.randomUUID(), null, "Project archive: North annex.", false);
  await turn.begin();
  const receipt = await turn.complete({ response: "Recorded", memoriesUsed: [], confidence: 0 });
  const memoryId = receipt.memoriesCreated![0]!;
  await createProject(projectId);
  await db.prepare("INSERT INTO bemax_conversation_projects VALUES(?,?)").bind(projectId, conversation).run();
  await db.prepare("UPDATE bemax_memory_nodes SET metadata=json_set(metadata, '$.projectId', ?) WHERE id=?").bind(projectId, memoryId).run();

  const repository = new D1MemoryRepository(db);
  const projectFindings = await repository.evidence(owner, projectId, Date.now());
  expect(projectFindings.find((finding) => finding.evidence.id === memoryId)).toMatchObject({
    evidence: { status: "verified", conversationId: conversation },
  });
  expect((await repository.evidence(owner, null, Date.now())).some((finding) => finding.evidence.id === memoryId)).toBe(false);
  expect((await repository.evidence("operator", projectId, Date.now())).some((finding) => finding.evidence.id === memoryId)).toBe(false);
});
it("keeps unlabelled memories out of every linked project until explicitly scoped", async () => {
  const a = "linked-isolation-a";
  const b = "linked-isolation-b";
  const conversation = (await conversations.create({ ownerId: owner })).id;
  const turn = new ChatTurn(db, owner, conversation, crypto.randomUUID(), null, "Private archive: North annex.", false);
  await turn.begin();
  const id = (await turn.complete({ response: "Recorded", memoriesUsed: [], confidence: 0 })).memoriesCreated![0]!;
  await createProject(a);
  await createProject(b);
  await db.batch([
    db.prepare("INSERT INTO bemax_conversation_projects VALUES(?,?)").bind(a, conversation),
    db.prepare("INSERT INTO bemax_conversation_projects VALUES(?,?)").bind(b, conversation),
  ]);
  const repository = new D1MemoryRepository(db);
  for (const scope of [a, b])
    expect((await repository.evidence(owner, scope, Date.now())).some((row) => row.evidence.id === id)).toBe(false);

  // With a durable explicit project binding, the matching project can use the original receipt.
  await db.prepare("UPDATE bemax_memory_nodes SET metadata=json_set(metadata, '$.projectId', ?) WHERE id=?").bind(a, id).run();
  expect((await repository.evidence(owner, a, Date.now())).find((row) => row.evidence.id === id)).toMatchObject({
    evidence: { status: "verified", conversationId: conversation },
  });
  expect((await repository.evidence(owner, b, Date.now())).some((row) => row.evidence.id === id)).toBe(false);
  expect((await repository.evidence("operator", a, Date.now())).some((row) => row.evidence.id === id)).toBe(false);
});
it("does not treat a completed MAX-SIM tree as an observed outcome", async () => {
  await db
    .prepare(
      "INSERT INTO max_sim_runs(id,game_id,sport,status,created_at) VALUES('sim','game 42','NBA','COMPLETED','2025-01-01T00:00:00Z')",
    )
    .run();
  const game = { gameId: "game 42" };
  expect(await (await ask("projection", game)).json()).toMatchObject({ status: "unavailable" });
  await db
    .prepare(
      "INSERT INTO max_sim_nodes(id,sim_run_id,condition,probability,impact_vector,outcome_state,depth) VALUES('root','sim','Start',60,'example','NEUTRAL',0)",
    )
    .run();
  expect(await (await ask("projection", game)).json()).toMatchObject({
    status: "candidate",
    abstained: true,
    evidence: [expect.objectContaining({ id: "sim", kind: "hypothesis" })],
  });
});
it("keeps a correction private without resurrecting the original after linking its conversation", async () => {
  const original = await statement("Conference venue: Studio Amber.");
  const other = (await conversations.create({ ownerId: owner })).id;
  const turn = new ChatTurn(db, owner, other, crypto.randomUUID(), null, "Conference venue: Studio Copper.", false);
  await turn.begin();
  const replacement = (await turn.complete({ response: "Saved", memoriesUsed: [], confidence: 0 })).memoriesCreated![0]!;
  await new MemoryGraph(db).link(owner, replacement, original, "corrects");
  expect(await (await ask("Evidence: conference venue")).json()).toMatchObject({ attribution: [replacement] });
  await db.batch([
    db.prepare(`INSERT INTO orchestration_projects VALUES('linked','linked','max-media','queued',?,NULL,'linked','linked','linked','2025-01-01','2025-01-01')`).bind(owner),
    db.prepare(`INSERT INTO orchestration_max_layer VALUES('linked','max-layer-discovery-v1','sample','auto')`),
    db.prepare(`INSERT INTO bemax_conversation_projects VALUES('linked',?)`).bind(other),
  ]);
  const answer = await (await ask("Evidence: conference venue")).json();
  expect(answer).toMatchObject({ abstained: true, attribution: [], evidence: [] });
  for (const hidden of [replacement, other, "Copper"]) expect(JSON.stringify(answer)).not.toContain(hidden);
});

it("withholds a scoped correction when its target is outside project scope", async () => {
  const original = await statement("Launch venue: Studio Amber.");
  const projectId = "scoped-correction-project";
  await createProject(projectId);
  const replacement = await new MemoryGraph(db).addNode({
    ownerId: owner, type: "evidence", label: "Launch venue", content: "Restricted location",
    metadata: { projectId, supersedes: original },
  });
  await new MemoryGraph(db).link(owner, replacement.id, original, "corrects");
  const findings = await new D1MemoryRepository(db).evidence(owner, projectId, Date.now());
  expect(findings.find((finding) => finding.evidence.id === replacement.id)).toMatchObject({
    evidence: { status: "unavailable" },
  });
  expect(findings.some((finding) => finding.evidence.id === original)).toBe(false);
});

it("compares statement values without changing the original quotations", async () => {
  await statement("Repair budget: 90 credits");
  await statement("Repair budget is 90 credits");
  expect(await (await ask("Evidence: repair budget")).json()).toMatchObject({ status: "verified" });
  await statement("Repair budget costs 50 credits");
  await statement("Repair budget costs 90 credits");
  expect(await (await ask("Evidence: repair budget costs 50")).json()).toMatchObject({
    status: "conflicting", abstained: true, attribution: [],
  });
});

it("checks numeric peers even when a value-specific query uses an unrecognized verb", async () => {
  await statement("Project 7 budget totals 90 credits");
  await statement("Project 8 budget totals 50 credits");
  const query = "Evidence: Project 7 budget totals 90";
  expect(await (await ask(query)).json()).toMatchObject({ status: "verified" });
  await statement("Project 7 budget totals 50 credits");
  expect(await (await ask(query)).json()).toMatchObject({ status: "conflicting", abstained: true, attribution: [] });
});

it("does not collapse a trailing project identifier into the value", async () => {
  const selected = await statement("North permit approval for project 21");
  const other = await statement("North permit approval for project 22");
  const answer = await (await ask("Evidence: North permit approval for project 21")).json();
  expect(answer).toMatchObject({ status: "verified", attribution: [selected] });
  expect(JSON.stringify(answer)).not.toContain(other);
  expect(JSON.stringify(answer)).not.toContain("project 22");
});

it("distinguishes trailing years from the quantity in a stated total", async () => {
  await statement("Project 9 budget totals 90 credits for 2026");
  await statement("Project 9 budget totals 50 credits for 2027");
  const query = "Evidence: Project 9 budget totals 90 credits for 2026";
  expect(await (await ask(query)).json()).toMatchObject({ status: "verified" });
  await statement("Project 9 budget totals 50 credits for 2026");
  expect(await (await ask(query)).json()).toMatchObject({ status: "conflicting", abstained: true, attribution: [] });
});

it("keeps recognized-value statements separate by trailing year", async () => {
  await statement("Project 10 budget is 90 credits for 2026");
  await statement("Project 10 budget is 90 credits for 2027");
  const query = "Evidence: Project 10 budget is 90 credits for 2026";
  expect(await (await ask(query)).json()).toMatchObject({ status: "verified" });
  await statement("Project 10 budget is 50 credits for 2026");
  expect(await (await ask(query)).json()).toMatchObject({
    status: "conflicting", abstained: true, attribution: [],
  });
});

it("compares the full canonical subject when its separator follows the label limit", async () => {
  const subject = `The confirmed allocation for the North annex ${"refurbishment ".repeat(5)}procurement work package`;
  await statement(`${subject}: approved`);
  await statement(`${subject}: rejected`);
  expect(await (await ask("Evidence: North annex allocation approved")).json()).toMatchObject({
    status: "conflicting", abstained: true, attribution: [],
  });
});

it("withholds a receipt-linked fragment that drops the end of a statement", async () => {
  await statement(`Release approval: ${"a".repeat(8000)} is denied.`);
  expect(await (await ask("Evidence: release approval")).json()).toMatchObject({ abstained: true, attribution: [] });
});

it("attributes only the matching full statement to its original turn and abstains on a missing subject", async () => {
  const messageId = crypto.randomUUID();
  const quote = "Archive location: North annex.";
  const other = "Delivery window: Friday morning.";
  const turn = new ChatTurn(db, owner, conversationId, messageId, null, `${quote} ${other}`, false);
  await turn.begin();
  const receipt = await turn.complete({ response: "Recorded", memoriesUsed: [], confidence: 0 });
  const [archive, delivery] = receipt.memoriesCreated!;
  const answer = await (await ask("Evidence: archive location")).json();
  expect(answer).toMatchObject({
    status: "verified", abstained: false, attribution: [archive],
    evidence: [expect.objectContaining({ id: archive, messageId, conversationId, source: "memory" })],
    response: expect.stringContaining(quote),
  });
  expect(JSON.stringify(answer)).not.toContain(other);
  expect(JSON.stringify(answer)).not.toContain(delivery!);
  expect(await (await ask("Evidence: lunar observatory")).json()).toMatchObject({
    status: "insufficient", abstained: true, evidence: [], attribution: [], memoriesUsed: [],
  });
});

it("withholds answers for an incomplete scope or a dangling correction", async ({ onTestFinished }) => {
  onTestFinished(async () => {
    await db.prepare("DELETE FROM bemax_memory_nodes WHERE owner_id=? AND id GLOB 'extra-[0-9]*'").bind(owner).run();
  });
  await new MemoryGraph(db).addNode({
    ownerId: owner,
    type: "evidence",
    label: "redirect",
    content: "old",
    metadata: { supersededBy: "inaccessible" },
  });
  expect(await (await ask("Evidence: redirect")).json()).toMatchObject({ status: "unavailable", attribution: [] });
  await statement("Colour: blue.");
  await db
    .prepare(
      `WITH RECURSIVE ids(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM ids WHERE i<201)
    INSERT INTO bemax_memory_nodes(id,owner_id,type,label,content,created_at) SELECT 'extra-'||i,?,'evidence','extra','value','2025-01-01T00:00:00Z' FROM ids`,
    )
    .bind(owner)
    .run();
  expect(await (await ask("Evidence: colour")).json()).toMatchObject({ status: "unavailable", attribution: [] });
});

it("qualifies project evidence before the window, including after a conversation link changes", async () => {
  const a = "window-east", b = "window-west";
  await createProject(a);
  await createProject(b);
  const shared = (await conversations.create({ ownerId: owner })).id;
  const other = (await conversations.create({ ownerId: owner })).id;
  const repo = new D1MemoryRepository(db);
  const read = (project: string, actor = owner) => repo.evidence(actor, project, Date.now());
  const turn = new ChatTurn(db, owner, shared, crypto.randomUUID(), null, "Archive wing: East entrance.", false);
  await turn.begin();
  const id = (await turn.complete({ response: "Saved", memoriesUsed: [], confidence: 0 })).memoriesCreated![0]!;
  expect((await repo.evidence(owner, null, Date.now())).some(r => r.evidence.id === id)).toBe(true);
  await db.batch([
    db.prepare("INSERT INTO bemax_conversation_projects VALUES(?,?)").bind(a, shared),
    db.prepare("INSERT INTO bemax_conversation_projects VALUES(?,?)").bind(b, shared),
    db.prepare("UPDATE bemax_memory_nodes SET metadata=json_set(metadata,'$.projectId',?) WHERE id=?").bind(a, id),
  ]);
  let count = 0;
  for (const size of [0, 1, 200, 201, 512]) {
    if (size > count) {
      await db.prepare(`WITH RECURSIVE ids(i) AS (SELECT ? UNION ALL SELECT i+1 FROM ids WHERE i<?)
        INSERT INTO bemax_memory_nodes(id,owner_id,type,label,content,created_at,metadata)
        SELECT 'window-'||i,?,'evidence','noise','noise','2099-01-01T00:00:00Z',json_object('conversationId',?) FROM ids`)
        .bind(count + 1, size, owner, shared).run();
      count = size;
    }
    const rows = await read(a);
    expect(rows).toMatchObject([{ evidence: { id, projectId: a, conversationId: shared, status: "verified" } }]);
    expect(await read(a)).toEqual(rows);
    expect(await read(b)).toEqual([]);
    expect(await read(a, "second-governor")).toEqual([]);
  }
  await db.prepare("UPDATE bemax_memory_nodes SET metadata=json_set(metadata,'$.project',?) WHERE id=?").bind(b, id).run();
  expect(await read(a)).toEqual([]);
  expect(await read(b)).toEqual([]);
  await db.batch([
    db.prepare("UPDATE bemax_memory_nodes SET metadata=json_remove(metadata,'$.project') WHERE id=?").bind(id),
    db.prepare("UPDATE bemax_conversation_projects SET conversation_id=? WHERE project_id=?").bind(other, a),
  ]);
  expect(await read(a)).toEqual([]);
  expect(await read(b)).toEqual([]);
});

it("checks adversarial claims, original receipts and repeat ordering across corrections", async () => {
  const sources = new Map<string, { messageId: string; quote: string }>();
  async function record(quote: string) {
    const messageId = crypto.randomUUID();
    const turn = new ChatTurn(db, owner, conversationId, messageId, null, quote, false);
    await turn.begin();
    const id = (await turn.complete({ response: "Saved", memoriesUsed: [], confidence: 0 })).memoriesCreated![0]!;
    sources.set(id, { messageId, quote });
    return id;
  }
  async function check(query: string, status: string, expected: string[]) {
    const read = async () => (await ask(`Evidence: ${query}`)).json<{ attribution: string[]; response: string; evidence: unknown[] }>();
    const answer = await read();
    expect(await read()).toEqual(answer);
    expect(answer).toMatchObject({ status, abstained: !expected.length });
    expect([...answer.attribution].sort()).toEqual([...expected].sort());
    for (const id of expected) {
      const { messageId, quote } = sources.get(id)!;
      expect(answer.evidence).toContainEqual(expect.objectContaining({ id, messageId, conversationId, status: "verified" }));
      expect(answer.response).toContain(JSON.stringify(quote));
    }
  }
  const one = await record("Quarry budget: 90 credits for 2026");
  const two = await record("Quarry budget  is  90.00 credits for 2026.");
  const later = await record("Quarry budget totals 50 credits for 2027.");
  await check("Quarry budget 2026", "verified", [one, two]);
  await check("Quarry budget 2027", "verified", [later]);
  const changed = await record("Quarry budget is 50.01 credits for 2026.");
  await check("Quarry budget 90 credits 2026", "conflicting", []);
  const graph = new MemoryGraph(db);
  await graph.link(owner, changed, one, "corrects");
  await graph.link(owner, changed, two, "supersedes");
  await check("Quarry budget 2026", "verified", [changed]);
  const east = await record("Reserve totals 9007199254740992 credits for project 41 in 2026.");
  const west = await record("Reserve: 30 credits for project 42 in 2026");
  await check("Reserve project 41", "verified", [east]);
  await check("Reserve project 42", "verified", [west]);
  await record("Reserve is 9007199254740993 credits for project 41 in 2026");
  await check("Reserve project 41", "conflicting", []);
  await check("Reserve project 43", "insufficient", []);
  await graph.addNode({ ownerId: owner, type: "evidence", label: "Obsolete tariff", content: "Retired",
    metadata: { createdAt: "2020-01-01T00:00:00Z", observedAt: "2020-01-01T00:00:00Z", expiresAt: "2021-01-01T00:00:00Z" } });
  await check("Obsolete tariff", "historical", []);
});

it("limits spending questions to budget subjects and retains plural dissent", async () => {
  const id = await statement("Upgrade budget: 2026 credits.");
  await statement("Workshop notes: Upgrade budget discussion.");
  const query = "Evidence: How much may I spend on upgrades?";
  expect(await (await ask(query)).json()).toMatchObject({ attribution: [id] });
  expect(await (await ask("Evidence: How much can we spend on upgrades 2026?")).json())
    .toMatchObject({ abstained: true });
  await statement("Upgrades budget: 800 credits.");
  expect(await (await ask(query)).json()).toMatchObject({ status: "conflicting", attribution: [] });
});

it("does not attribute a single-turn receipt to a node claiming multiple sources", async () => {
  const id = await statement("Dock location: West terminal.");
  await db.prepare("UPDATE bemax_memory_nodes SET metadata=json_insert(metadata,'$.sourceMessageIds[#]','unknown') WHERE id=?")
    .bind(id).run();
  expect(await (await ask("Evidence: Dock location")).json()).toMatchObject({ abstained: true, attribution: [] });
});
