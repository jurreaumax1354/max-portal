import {
  applyD1Migrations,
  createExecutionContext,
  env,
  waitOnExecutionContext,
  type D1Migration,
} from "cloudflare:test";
import { beforeAll, it, expect } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/types";
const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
}, 30000);
async function call(
  body?: unknown,
  token = "synthetic-test-token",
  run = "test",
) {
  const ctx = createExecutionContext();
  const res = await worker.fetch(
    new Request("https://portal.test/api/sports/paper?run=" + run, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }),
    bindings,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return res;
}
it("isolates paper evidence and rejects unsupported operations", async () => {
  expect((await call(undefined, "invalid")).status).toBe(401);
  expect((await call(undefined, "synthetic-operator-token")).status).toBe(403);
  expect(
    (
      await call({
        revision: 0,
        requestId: crypto.randomUUID(),
        command: { type: "deposit" },
      })
    ).status,
  ).toBe(400);
});
it("serialises concurrent commands, replays once and protects evidence", async () => {
  const writes = ["A", "B"].map((actor) => ({
    revision: 0,
    requestId: crypto.randomUUID(),
    command: { type: "subscribe", actor },
  }));
  const responses = await Promise.all(writes.map((w) => call(w)));
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
  const idx = responses.findIndex((r) => r.ok);
  const saved = await responses[idx].json();
  expect(saved).toMatchObject({
    revision: 1,
    state: { subscriptions: 500, reconciled: true },
  });
  expect(await (await call(writes[idx])).json()).toEqual(saved);
  expect(
    (await call({ ...writes[idx], command: { type: "tick" } })).status,
  ).toBe(409);
  expect(await (await call()).json()).toEqual(saved);
  expect(
    await (await call(undefined, "synthetic-second-governor-token")).json(),
  ).toMatchObject({ revision: 0 });
  expect(
    await (await call(undefined, undefined, "other")).json(),
  ).toMatchObject({ revision: 0 });
  await expect(
    bindings.DB.prepare("DELETE FROM sports_paper_events").run(),
  ).rejects.toThrow(/immutable/);
});
