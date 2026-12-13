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
it("withholds answers for an incomplete scope or a dangling correction", async () => {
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
