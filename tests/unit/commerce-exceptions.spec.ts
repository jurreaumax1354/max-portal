import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { expect, it, afterEach } from "vitest";
import {
  commerceExceptions,
  exceptionPath,
} from "../../apps/worker/src/commerce-exceptions";
import {
  enqueueNotification,
  deliverNotification,
} from "../../apps/worker/src/notification-outbox";
import { sha256 } from "../../apps/worker/src/access";
import type { Env } from "../../apps/worker/src/types";
const handles: DatabaseSync[] = [];
afterEach(() => {
  for (const h of handles.splice(0)) h.close();
});
export async function caseFixture() {
  const sql = new DatabaseSync(":memory:");
  handles.push(sql);
  const ddl = readFileSync(
    "apps/worker/d1/migrations/0006_ecosystem.sql",
    "utf8",
  ).match(/CREATE TABLE access_audit \([\s\S]+?\);/)![0];
  sql.exec(
    ddl +
      readFileSync(
        "apps/worker/d1/proposals/marketplace-notifications/01_outbox.sql",
        "utf8",
      ) +
      `
 CREATE TABLE staff_sessions(id TEXT PRIMARY KEY,user_id TEXT,revoked_at INTEGER,expires_at INTEGER);
 CREATE TABLE marketplace_attempts(order_id TEXT PRIMARY KEY,state TEXT,checked INTEGER,observed_ref TEXT);
 CREATE TABLE marketplace_attempt_events(order_id TEXT,outcome TEXT,recorded_at TEXT,evidence TEXT);
 INSERT INTO marketplace_attempts VALUES('order-1','conflict',1,'cs_test_case');
 INSERT INTO marketplace_attempt_events VALUES('order-1','stripe-test:evt_refund','2026-01-01','{"state":"refunded","private":"redact"}');`,
  );
  const db = {
    prepare: (q: string) => {
      const statement = sql.prepare(q);
      const bound = (...args: (string | number | null)[]) => ({
        first: async () => statement.get(...args) ?? null,
        run: async () => statement.run(...args),
        all: async () => ({ results: statement.all(...args) }),
      });
      return { ...bound(), bind: bound };
    },
  } as unknown as D1Database;
  const governor = "test-governor",
    operator = "test-operator";
  const env = {
    DB: db,
    ENV: "development",
    ENVIRONMENT: "local-evidence",
    GOVERNOR_API_TOKEN: governor,
    STAFF_CREDENTIALS: JSON.stringify([
      {
        id: "fixture-operator",
        role: "Operator",
        tokenSha256: await sha256(operator),
      },
    ]),
  } as Env;
  const id = await enqueueNotification(
    db,
    { orderId: "order-1", kind: "order-confirmed", decisionId: "decision-1" },
    1,
  );
  await deliverNotification(
    db,
    { replaySafe: false, send: async () => ({ status: "permanent" }) },
    () => 1,
  );
  function call({
    token = governor,
    key,
    body,
    mode = env.ENVIRONMENT,
  }: { token?: string; key?: string; body?: object; mode?: string } = {}) {
    return commerceExceptions(
      new Request(
        "http://localhost" +
          exceptionPath +
          (key ? "?id=" + encodeURIComponent(key) : ""),
        {
          method: body ? "POST" : "GET",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: body ? JSON.stringify(body) : undefined,
        },
      ),
      { ...env, ENVIRONMENT: mode },
    );
  }
  return { call, sql, key: "notice:" + id, operator };
}
it("applies Governor authorization before data lookup in every mode and method", async () => {
  const { call, operator, key } = await caseFixture();
  expect((await call({ token: operator })).status).toBe(403);
  expect(
    (
      await call({
        token: operator,
        key,
        body: { disposition: "ESCALATED", previous: "" },
      })
    ).status,
  ).toBe(403);
  expect((await call({ token: "customer-cookie", key })).status).toBe(401);
  expect((await call({ mode: "production" })).status).toBe(404);
});
it("lists held and conflict cases, redacts payload, and appends a single audited disposition", async () => {
  const { call, sql, key } = await caseFixture();
  const list = await call();
  expect(list.headers.get("Cache-Control")).toBe("no-store");
  expect(
    (await list.json()).items.map((r: { state: string }) => r.state),
  ).toEqual(["held", "conflict"]);
  const results = await Promise.all([
    call({ key, body: { disposition: "ESCALATED", previous: "" } }),
    call({ key, body: { disposition: "UNDER_REVIEW", previous: "" } }),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  const detail = await (await call({ key })).json();
  expect(detail.reviews).toMatchObject([
    { actor: "governor", reason: expect.any(String) },
  ]);
  expect(detail.delivery[0].state).toBe("held");
  expect(detail.evidence).toMatchObject([{ category: "Refund evidence" }]);
  expect(JSON.stringify(detail)).not.toContain("redact");
  expect(
    sql.prepare("SELECT state, attempts FROM notification_outbox").get(),
  ).toEqual({ state: "held", attempts: 1 });
  expect(sql.prepare("SELECT state FROM marketplace_attempts").get()).toEqual({
    state: "conflict",
  });
});

it("distinguishes an empty queue from unavailable storage and keeps source evidence", async () => {
  const { call, sql, key } = await caseFixture();
  sql.exec(
    "UPDATE notification_outbox SET state='sent'; UPDATE marketplace_attempts SET state='linked'",
  );
  expect(await (await call()).json()).toEqual({ items: [], more: false });
  expect(
    (await call({ key, body: { disposition: "ESCALATED", previous: "" } }))
      .status,
  ).toBe(404);
  expect(
    sql.prepare("SELECT count(*) AS n FROM marketplace_attempt_events").get(),
  ).toEqual({ n: 1 });
  sql.exec("DROP TABLE marketplace_attempts");
  expect((await call()).status).toBe(503);
});
