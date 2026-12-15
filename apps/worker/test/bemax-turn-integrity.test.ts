import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import { ConversationRepository } from "../src/bemax/conversation/repository";
import { ChatTurn, chatTurnId, TurnConflict } from "../src/bemax/conversation/turn";
import type { Env } from "../src/types";

const { DB: db, TEST_MIGRATIONS } = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const owner = "governor";
const repo = new ConversationRepository(db);
const answer = (response: string) => ({ response, memoriesUsed: [], confidence: 0 });
beforeAll(async () => { await applyD1Migrations(db, TEST_MIGRATIONS); });

it("keeps concurrent sources distinct and replays only the winning reply and complete alias map", async () => {
  const { id } = await repo.create({ ownerId: owner });
  const first = "Archive the signed delivery record.";
  const second = "Confirm the warehouse delivery date.";
  const message = `${first} ${first} ${second}`;
  const a = await chatTurnId(owner, id, "archive");
  const b = await chatTurnId(owner, id, "delivery");
  const archive = () => new ChatTurn(db, owner, id, a, null, message, false);
  const delivery = new ChatTurn(db, owner, id, b, null, second, false);
  const left = archive(), right = archive();
  await Promise.all([left.begin(), delivery.begin(), right.begin()]);
  const [saved, other, duplicate] = await Promise.all([
    left.complete(answer("Left reply")), delivery.complete(answer("Delivery reply")), right.complete(answer("Right reply")),
  ]);
  expect(duplicate).toEqual(saved);
  expect(await archive().replay()).toEqual(saved);
  expect(await delivery.replay()).toEqual(other);
  expect(await repo.messages(id, owner)).toHaveLength(4);
  const [one, two] = saved.memoriesCreated!;
  expect(Object.values(saved.memoryIdMap!)).toEqual([one, one, two]);
  const nodes = await db.prepare(`SELECT id, content, json_extract(metadata,'$.sourceMessageIds[0]') AS source
    FROM bemax_memory_nodes WHERE owner_id=? AND json_extract(metadata,'$.conversationId')=?`).bind(owner, id).all();
  expect(nodes.results).toHaveLength(3);
  expect(nodes.results).toEqual(expect.arrayContaining([
    { id: one, content: first, source: a }, { id: two, content: second, source: a },
    { id: other.memoriesCreated![0], content: second, source: b },
  ]));

  const { response: _reply, ...receipt } = saved;
  const aliases = Object.entries(receipt.memoryIdMap!);
  for (const change of [
    { memoriesCreated: [one], memoryIdMap: Object.fromEntries(aliases.slice(0, 2)) },
    { memoryIdMap: Object.fromEntries(aliases.slice(1)) },
    { memoriesCreated: [], memoryIdMap: {} },
    { memoriesCreated: other.memoriesCreated, memoryIdMap: other.memoryIdMap },
  ]) {
    await db.prepare("UPDATE bemax_messages SET metadata=? WHERE id=?")
      .bind(JSON.stringify({ ...receipt, ...change }), `reply-${a}`).run();
    await expect(archive().replay()).rejects.toBeInstanceOf(TurnConflict);
  }
  expect(await delivery.replay()).toEqual(other);
});

it("rejects swapped node text even when source IDs and receipt targets still match", async () => {
  const { id } = await repo.create({ ownerId: owner });
  const turn = new ChatTurn(db, owner, id, crypto.randomUUID(), null, "Remember the original delivery date.", false);
  await turn.begin();
  const saved = await turn.complete(answer("Recorded"));
  await db.prepare("UPDATE bemax_memory_nodes SET content=? WHERE id=?")
    .bind("Remember a different delivery date.", saved.memoriesCreated![0]).run();
  await expect(turn.replay()).rejects.toBeInstanceOf(TurnConflict);
});

it("replays a genuinely empty receipt", async () => {
  const { id } = await repo.create({ ownerId: owner });
  const turn = new ChatTurn(db, owner, id, crypto.randomUUID(), null, "Thanks", false);
  await turn.begin();
  const saved = await turn.complete(answer("Welcome"));
  expect(saved).toMatchObject({ memoriesCreated: [], memoryIdMap: {} });
  expect(await turn.replay()).toEqual(saved);
});

it("requires the same complete source and receipt for replay, evidence and chat retrieval", async () => {
  const { D1MemoryRepository } = await import("../src/bemax/retrieval/d1-repository");
  const { MemoryRetrievalService } = await import("../src/bemax/retrieval/service");
  const reader = new D1MemoryRepository(db);
  const { id } = await repo.create({ ownerId: owner });
  const key = crypto.randomUUID();
  const turn = new ChatTurn(db, owner, id, key, null, "The lunar delivery budget is $900. Archive the entire signed receipt.", false);
  await turn.begin();
  const saved = await turn.complete(answer("Recorded"));
  const [first, second] = saved.memoriesCreated!;
  const status = async () => (await reader.evidence(owner, null, Date.now())).find(r => r.evidence.id === first)?.evidence.status;
  const update = (value: unknown) => db.prepare("UPDATE bemax_messages SET metadata=? WHERE id=?")
    .bind(value === null ? null : JSON.stringify(value), `reply-${key}`).run();
  expect(await status()).toBe("verified");
  const { response: _, ...receipt } = saved;
  for (const broken of [null, { memoriesCreated: [first] }, { ...receipt, memoryIdMap: {} },
    { ...receipt, memoryIdMap: undefined }, { ...receipt, memoriesUsed: [" "] },
    { ...receipt, memoriesCreated: [second, first] }, { ...receipt, webSources: [] }]) {
    await update(broken);
    await expect(turn.replay()).rejects.toBeInstanceOf(TurnConflict);
    expect(await status()).not.toBe("verified");
    expect(await new MemoryRetrievalService(reader).retrieveForChat("lunar", owner)).toEqual([]);
  }
  await update(receipt);
  expect(await turn.replay()).toEqual(saved);
  expect(await status()).toBe("verified");
  await db.prepare("UPDATE bemax_memory_nodes SET metadata=json_set(metadata,'$.sourceMessageIds[0]','other') WHERE id=?").bind(second).run();
  await expect(turn.replay()).rejects.toBeInstanceOf(TurnConflict);
  expect(await status()).not.toBe("verified");
});

it("rejects malformed citations before writing and replays valid requested web sources", async () => {
  const { id } = await repo.create({ ownerId: owner });
  const turn = new ChatTurn(db, owner, id, crypto.randomUUID(), null, "Check the archive for this record.", true);
  const source = { id: "web-1", title: "Archive", snippet: "Summary", url: "https://example.org/archive" };
  await turn.begin();
  for (const change of [{ id: "" }, { title: " " }, { url: "http://example.org" }, { snippet: null }]) {
    await expect(turn.complete({ ...answer("Bad"), webSources: [{ ...source, ...change } as typeof source] }))
      .rejects.toBeInstanceOf(TurnConflict);
    expect(await turn.replay()).toBeNull();
  }
  const saved = await turn.complete({ ...answer("Good"), webSources: [source] });
  expect(await turn.replay()).toEqual(saved);
});
