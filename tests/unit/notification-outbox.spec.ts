import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import {
  deliverNotification,
  enqueueNotification,
  notificationExceptions,
} from "../../apps/worker/src/notification-outbox";

const instances: DatabaseSync[] = [];
afterEach(() => {
  for (const db of instances.splice(0)) db.close();
});
function store() {
  const sql = new DatabaseSync(":memory:");
  instances.push(sql);
  sql.exec(
    readFileSync(
      "apps/worker/d1/proposals/marketplace-notifications/01_outbox.sql",
      "utf8",
    ),
  );
  const db = {
    prepare: (query: string) => ({
      all: async () => ({ results: sql.prepare(query).all() }),
      bind: (...args: (number | string | null)[]) => ({
        first: async () => sql.prepare(query).get(...args) ?? null,
        run: async () => sql.prepare(query).run(...args),
        all: async () => ({ results: sql.prepare(query).all(...args) }),
      }),
    }),
  } as unknown as D1Database;
  return { db, sql };
}
const intent = {
  orderId: "order1",
  kind: "order-confirmed",
  decisionId: "confirmed1",
} as const;
it("deduplicates intents and claims, and backs off before retry", async () => {
  const { db, sql } = store();
  let now = 100;
  const send = vi
    .fn()
    .mockRejectedValueOnce(Error("offline"))
    .mockResolvedValue({ status: "sent", receipt: "delivered" });
  const sender = { send, replaySafe: true };
  const key = await enqueueNotification(db, intent, now);
  expect(await enqueueNotification(db, intent, now)).toBe(key);
  expect(
    await Promise.all([
      deliverNotification(db, sender, () => now),
      deliverNotification(db, sender, () => now),
    ]),
  ).toEqual(["retry", "idle"]);
  const exceptions = await notificationExceptions(db);
  expect(exceptions.items).toMatchObject([
    { id: key, state: "retry", attempts: 1 },
  ]);
  expect(await deliverNotification(db, sender, () => now + 59_999)).toBe(
    "idle",
  );
  now += 60_000;
  expect(await deliverNotification(db, sender, () => now)).toBe("sent");
  expect(send.mock.calls.map(([x]) => x.key)).toEqual([key, key]);
  expect((await notificationExceptions(db)).items).toEqual([]);
  expect(
    sql
      .prepare("SELECT state FROM notification_history ORDER BY seq")
      .all()
      .map((r) => r.state),
  ).toEqual(["queued", "sending", "retry", "sending", "sent"]);
});
it.each([true, false])(
  "recovers expired leases only with replay guarantee %s",
  async (replaySafe) => {
    const { db, sql } = store();
    const key = await enqueueNotification(db, intent, 0);
    sql
      .prepare(
        "UPDATE notification_outbox SET state='sending',attempts=1,due_ms=1,lease='expired' WHERE id=?",
      )
      .run(key);
    const send = vi
      .fn()
      .mockResolvedValue({ status: "sent", receipt: "same_delivery" });
    expect(await deliverNotification(db, { send, replaySafe }, () => 1)).toBe(
      replaySafe ? "sent" : "held",
    );
    expect(send).toHaveBeenCalledTimes(replaySafe ? 1 : 0);
  },
);
it("holds permanent and exhausted outcomes for staff without redelivery", async () => {
  const { db } = store();
  await enqueueNotification(db, intent, 0);
  const sender = {
    replaySafe: true,
    send: vi.fn().mockResolvedValue({ status: "retry" }),
  };
  for (let i = 0; i < 5; i++)
    expect(await deliverNotification(db, sender, () => i * 1_000_000)).toBe(
      i === 4 ? "held" : "retry",
    );
  expect(await deliverNotification(db, sender, () => 8_000_000)).toBe("idle");
  await enqueueNotification(db, { ...intent, decisionId: "second" }, 0);
  sender.send.mockResolvedValue({ status: "permanent" });
  expect(await deliverNotification(db, sender, () => 0)).toBe("held");
  expect((await notificationExceptions(db)).items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ state: "held", reason: "delivery-rejected" }),
      expect.objectContaining({ state: "held", attempts: 5 }),
    ]),
  );
});
