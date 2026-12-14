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
