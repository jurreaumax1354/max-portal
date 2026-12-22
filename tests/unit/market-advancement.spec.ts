import { createHmac, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import adapter from "../../apps/customer-payments/src/index";
import { sandboxWebhook } from "../../apps/customer-payments/src/sandbox-webhook";
import { pilotPaymentReport } from "../../apps/worker/src/payment-report";
import {
  paymentReport,
  type PaymentEvidence,
} from "../../icvs/mmos/payment-evidence";
import { commercePipeline } from "../../icvs/mmos/commerce-pipeline";
import { lineageFixture } from "../fixtures/revenue-lineage";
import { receive } from "../../icvs/mmos/marketplace-interest";

const orderId = "515d7a0e-dead-4717-baf0-07eb32aa25ef",
  sessionId = "cs_test_demo",
  customerId = "customer:" + "a".repeat(64);
const now = 1800000002;
const key = "whsec_" + randomUUID();
const input = {
  orderId,
  customerId,
  amount: 1200,
  currency: "USD",
  title: "Synthetic",
  returnUrl: "https://market.test/account?order=" + orderId,
};
const databases: DatabaseSync[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  while (databases.length) databases.pop()!.close();
});
function db() {
  const sql = new DatabaseSync(":memory:");
  databases.push(sql);
  const binding = {
    prepare: (q: string) => ({
      bind: (...params: string[]) => {
        const statement = sql.prepare(q);
        return {
          first: async (field?: string) => {
            const row = statement.get(...params);
            return field ? row?.[field] : row;
          },
          all: async () => ({ results: statement.all(...params) }),
          run: async () => statement.run(...params),
        };
      },
    }),
  } as unknown as D1Database;
  return { binding, sql };
}
async function setup(local = false) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now * 1000);
  const privateStore = db(),
    pilot = db();
  privateStore.sql.exec(
    readFileSync(
      "apps/customer-payments/migrations/0001_checkout_sessions.sql",
      "utf8",
    ),
  );
  const snapshot = lineageFixture("incomplete");
  snapshot.receipts = [];
  snapshot.order.id = snapshot.order.orderId = orderId;
  snapshot.reports[0].orderId = orderId;
  pilot.sql
    .exec(`CREATE TABLE marketplace_orders(id TEXT PRIMARY KEY,customer_id,release_id,status,accepted_at,accepted_terms,price_minor,currency,review_ref_hash,provider_ref);
 CREATE TABLE marketplace_attempts(order_id,state,observed_ref);
 CREATE TABLE marketplace_attempt_events(order_id,outcome,evidence);`);
  pilot.sql
    .prepare("INSERT INTO marketplace_orders VALUES(?,?,?,?,?,?,?,?,?,?)")
    .run(
      orderId,
      customerId,
      "release-3",
      "paid",
      snapshot.order.acceptedAt,
      JSON.stringify(snapshot.review),
      1200,
      "USD",
      "review",
      sessionId,
    );
  pilot.sql
    .prepare("INSERT INTO marketplace_attempts VALUES(?,?,?)")
    .run(orderId, "linked", sessionId);
  pilot.sql.exec(
      readFileSync(
        "apps/worker/d1/migrations/0006_ecosystem.sql",
        "utf8",
      ).match(/CREATE TABLE access_audit \([\s\S]+?\);/)![0],
  );
  if (local)
    pilot.sql.exec(`
    CREATE TABLE staff_sessions(id TEXT,user_id TEXT,revoked_at INTEGER,expires_at INTEGER);
    ALTER TABLE marketplace_attempt_events ADD COLUMN recorded_at TEXT DEFAULT 'fixture-time';`,
    );
  const env = {
    LOCAL_RECEIPTS: local ? ("local-evidence" as const) : undefined,
    DB: privateStore.binding,
    PILOT: pilot.binding,
    STRIPE_SECRET_KEY: "sk_test_" + randomUUID(),
    MARKETPLACE_ORIGIN: "https://market.test",
    STRIPE_WEBHOOK_SECRET: key,
    ENVIRONMENT: "sandbox",
  };
  const charge = {
    id: "ch_test",
    object: "charge",
    payment_intent: "pi_test",
    amount: 1200,
    currency: "usd",
    paid: true,
    captured: true,
    amount_captured: 1200,
    status: "succeeded",
    amount_refunded: 0,
    refunded: false,
    livemode: false,
  };
  const session = {
    id: sessionId,
    object: "checkout.session",
    mode: "payment",
    livemode: false,
    metadata: { orderId },
    client_reference_id: orderId,
    amount_total: 1200,
    currency: "usd",
    payment_status: "paid",
    status: "complete",
    payment_intent: {
      id: "pi_test",
      latest_charge: charge,
      livemode: false,
      status: "succeeded",
    },
  };
  const provider = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      expect(new Headers(init.headers).get("Idempotency-Key")).toBe(orderId);
      expect(
        (init.body as URLSearchParams).get(
          "line_items[0][price_data][unit_amount]",
        ),
      ).toBe("1200");
      return Response.json({
        id: sessionId,
        livemode: false,
        url: "https://checkout.stripe.com/pay/fixture",
      });
    }
    if (url.includes("payment_intent="))
      return Response.json({ has_more: false, data: [{ id: sessionId }] });
    return Response.json(session);
  });
  vi.stubGlobal("fetch", provider);
  const checkout = (patch = {}) =>
    adapter.fetch(
      new Request("https://payments.internal/checkout", {
        method: "POST",
        headers: { "Idempotency-Key": orderId },
        body: JSON.stringify({ ...input, ...patch }),
      }),
      env,
    );
  expect((await checkout()).status).toBe(200);
  const notify = (patch = {}, age = 0, secret = key) => {
    const raw = JSON.stringify({
      id: "evt_test",
      type: "checkout.session.completed",
      livemode: false,
      created: now,
      data: { object: { ...session, payment_intent: "pi_test" } },
      ...patch,
    });
    const t = now - age;
    const sig = createHmac("sha256", secret)
      .update(t + "." + raw)
      .digest("hex");
    return sandboxWebhook(
      new Request("https://local.test/", {
        method: "POST",
        body: raw,
        headers: { "stripe-signature": "t=" + t + ",v1=" + sig },
      }),
      env,
    );
  };
  const events = () =>
    pilot.sql
      .prepare("SELECT evidence FROM marketplace_attempt_events")
      .all()
      .map((r) => JSON.parse(String(r.evidence)));
  const report = () => pilotPaymentReport(pilot.binding, snapshot);
  const payment = () =>
    adapter.fetch(
      new Request("https://payments.internal/payments/" + sessionId),
      env,
    );
  return {
    checkout,
    events,
    notify,
    report,
    provider,
    payment,
    pilot,
    session,
    charge,
    snapshot,
  };
}
it("reuses checkout, rejects repricing, wrong currency and owner", async () => {
  const f = await setup();
  expect((await f.checkout()).status).toBe(200);
  for (const patch of [
    { amount: 0 },
    { amount: 1 },
    { currency: "CAD" },
    { customerId: "customer:" + "b".repeat(64) },
  ])
    expect((await f.checkout(patch)).ok).toBe(false);
  expect(f.provider).toHaveBeenCalledTimes(1);
});
it("verifies capture and journals once across concurrent deliveries and retries", async () => {
  const f = await setup();
  expect(await (await f.payment()).json()).toMatchObject({
    orderId,
    captureId: "ch_test",
    status: "paid",
  });
  for (const r of await Promise.all([f.notify(), f.notify()]))
    expect(r.status).toBe(200);
  expect((await f.notify({}, 30)).status).toBe(200);
  expect((await f.notify({ created: now - 1 })).status).toBe(409);
  expect(f.events()).toHaveLength(1);
  expect(f.events()[0]).not.toHaveProperty("customerId");
  const report = await f.report();
  expect(report.lineage.rows.map((r) => r.status)).toEqual([
    "MATCHED",
    "MATCHED",
    "MATCHED",
    "INCOMPLETE",
    "INCOMPLETE",
    "INCOMPLETE",
  ]);
  expect(f.events()).toHaveLength(1);
});
it("rejects invalid signatures, stale or future timestamps and live evidence before provider lookup", async () => {
  const f = await setup();
  for (const r of [
    await f.notify({}, 0, "wrong"),
    await f.notify({}, 301),
    await f.notify({}, -301),
    await f.notify({ livemode: true }),
  ])
    expect(r.status).toBe(400);
  expect(f.provider).toHaveBeenCalledTimes(1);
  expect(f.events()).toEqual([]);
});
it("blocks a mismatched session or pilot owner", async () => {
  const f = await setup();
  f.session.amount_total++;
  expect((await f.notify()).status).toBe(409);
  f.session.amount_total--;
  f.pilot.sql.exec("UPDATE marketplace_orders SET customer_id='elsewhere'");
  expect((await f.notify()).status).toBe(409);
  expect(f.events()).toEqual([]);
});
it("records partial and full refund snapshots independently from order state", async () => {
  const f = await setup();
  for (const n of [200, 1200]) {
    f.charge.amount_refunded = n;
    f.charge.refunded = n === 1200;
    expect(
      (
        await f.notify({
          id: "evt_" + n,
          type: "charge.refunded",
          data: { object: f.charge },
        })
      ).status,
    ).toBe(200);
    expect(await (await f.payment()).json()).toMatchObject({
      status: n === 1200 ? "refunded" : "paid",
    });
  }
  expect((await f.report()).issues).toContain(
    "Refund requires net reconciliation",
  );
  expect((await f.report()).refundedMinor).toBeNull();
});
it.each(["charge.dispute.created", "charge.dispute.funds_withdrawn"])(
  "holds %s for review",
  async (type) => {
    const f = await setup();
    const object = {
      object: "dispute",
      id: "dp_test",
      payment_intent: "pi_test",
      charge: "ch_test",
      amount: 300,
      currency: "usd",
      livemode: false,
    };
    expect((await f.notify({ type, data: { object } })).status).toBe(200);
    expect(f.events()[0]).toMatchObject({
      disputeId: "dp_test",
      disputeMinor: 300,
    });
    expect((await f.report()).issues.length).toBeGreaterThan(0);
  },
);
it.each([
  ["payment_intent.payment_failed", "failed"],
  ["payment_intent.canceled", "cancelled"],
  ["payment_intent.amount_capturable_updated", "authorized"],
])("retains %s as evidence only", async (type, state) => {
  const f = await setup();
  expect(
    (
      await f.notify({
        type,
        data: {
          object: {
            object: "payment_intent",
            id: "pi_test",
            livemode: false,
            currency: "usd",
            amount: 1200,
          },
        },
      })
    ).status,
  ).toBe(200);
  expect(f.events()[0].state).toBe(state);
  expect((await f.report()).issues).toContain("Review " + state);
});
it("holds missing events, duplicated evidence, mismatches and conflicting references", async () => {
  const f = await setup();
  expect((await f.report()).issues).toContain("Missing provider event");
  await f.notify();
  const event: PaymentEvidence = f.events()[0];
  for (const events of [
    [event, event],
    [event, { ...event, amount: 2 }],
    [{ ...event, orderId: "other" }],
    [{ ...event, sessionId: "other" }],
  ]) {
    const report = paymentReport(f.snapshot, sessionId, events);
    expect(report.issues.length).toBeGreaterThan(0);
    expect(report.lineage.rows[2].status).not.toBe("MATCHED");
  }
});
it("separates commercial teams and excludes withdrawn customers from open counts", () => {
  const item = receive(
    { domain: "customer", id: "visitor" },
    {
      id: "work",
      revision: 1,
      title: "Study",
      category: "art",
      state: "published",
      assetDigest: "test",
    },
    {
      listingId: "work",
      revision: 1,
      key: randomUUID(),
      kind: "purchase interest",
      message: "Interested",
      consent: true,
    },
  );
  const groups = commercePipeline(
    ["MAX-ART", "MAX-COMMERCE", "MAX-ART"].map((team, i) => ({
      ...item,
      id: String(i),
      history: [
        { ...item.history[0], team, stage: i === 2 ? "withdrawn" : "received" },
      ],
    })),
  );
  expect(groups.map((g) => [g.team, g.open, g.customers, g.interests])).toEqual(
    [
      ["MAX-ART", 1, 1, 1],
      ["MAX-COMMERCE", 1, 1, 1],
    ],
  );
  expect(JSON.stringify(groups)).not.toContain("visitor");
});

it("never promotes delayed completion after a refund or conflicting capture", async () => {
  const f = await setup();
  f.charge.amount_refunded = 50;
  expect((await f.notify()).status).toBe(200);
  expect((await f.report()).lineage.rows[2].status).toBe("INCOMPLETE");
  const event = f.events()[0];
  expect(
    paymentReport(f.snapshot, sessionId, [
      event,
      { ...event, eventId: "evt_new" },
    ]).issues,
  ).toContain("Multiple capture notifications");
  f.snapshot.receipts = lineageFixture("incomplete").receipts;
  expect(paymentReport(f.snapshot, sessionId, [event]).issues).toContain(
    "Conflicting capture record",
  );
});

it("holds a capture linked to another intent", async () => {
  const f = await setup();
  f.charge.payment_intent = "pi_other";
  expect((await f.notify()).status).toBe(409);
  expect(f.events()).toEqual([]);
});

it("recovers a redelivered event once the order and attempt are linked", async () => {
  const f = await setup();
  f.pilot.sql.exec("UPDATE marketplace_attempts SET state='unknown'");
  expect((await f.notify()).status).toBe(409);
  expect(f.events()).toHaveLength(0);
  f.pilot.sql.exec("UPDATE marketplace_attempts SET state='linked'");
  expect((await f.notify()).status).toBe(200);
  expect((await f.notify()).status).toBe(200);
  expect(f.events()).toHaveLength(1);
});

it("keeps older cumulative refund evidence received after the full refund", async () => {
  const f = await setup();
  f.charge.amount_refunded = 1200;
  f.charge.refunded = true;
  for (const [n, at] of [
    [1200, now],
    [200, now - 1],
  ]) {
    const msg = {
      id: "evt_refund_" + n,
      type: "charge.refunded",
      created: at,
      data: {
        object: { ...f.charge, amount_refunded: n, refunded: n === 1200 },
      },
    };
    expect((await f.notify(msg)).status).toBe(200);
    expect((await f.notify(msg)).status).toBe(200);
  }
  expect(f.events().map((row) => row.refunded)).toEqual([1200, 200]);
  expect((await f.report()).issues).toEqual([
    "Refund requires net reconciliation",
  ]);
  expect((await f.report()).refundedMinor).toBeNull();
});

it("does not promote a dispute resolution received before creation", async () => {
  const f = await setup();
  const object = {
    object: "dispute",
    id: "dp_test",
    payment_intent: "pi_test",
    charge: "ch_test",
    amount: 300,
    currency: "usd",
    livemode: false,
    status: "won",
  };
  const closed = { type: "charge.dispute.closed", data: { object } };
  expect((await f.notify(closed)).status).toBe(200);
  expect((await f.notify(closed)).status).toBe(200);
  expect(f.events()[0]).toMatchObject({
    state: "dispute-closed",
    disputeResolution: "won",
  });
  expect((await f.report()).issues).toContain(
    "Missing dispute creation evidence",
  );
  expect(
    (
      await f.notify({
        id: "evt_open",
        type: "charge.dispute.created",
        data: { object: { ...object, status: "needs_response" } },
      })
    ).status,
  ).toBe(200);
  const report = await f.report();
  expect(report.issues).not.toContain("Missing dispute creation evidence");
  expect(report.lineage.rows[2].status).toBe("INCOMPLETE");
});

it("rejects an incomplete journal window without deleting any evidence", async () => {
  const f = await setup();
  expect((await f.notify()).status).toBe(200);
  f.pilot.sql
    .exec(`WITH RECURSIVE extra(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM extra WHERE n<100)
    INSERT INTO marketplace_attempt_events SELECT order_id,'stripe-test:evt_more_'||n,
    json_set(evidence,'$.eventId','evt_more_'||n) FROM extra CROSS JOIN marketplace_attempt_events
    WHERE outcome='stripe-test:evt_test'`);
  expect(f.events()).toHaveLength(101);
  await expect(f.report()).rejects.toThrow("Evidence window incomplete");
  expect(f.events()).toHaveLength(101);
});

import {
  commerceExceptions,
  exceptionPath,
} from "../../apps/worker/src/commerce-exceptions";
import { sha256 } from "../../apps/worker/src/access";
import type { Env } from "../../apps/worker/src/types";
import { sportsRehearsal } from "../fixtures/sports-entitlement";
async function queue() {
  const f = await setup(true);
  const sql = f.pilot.sql;
  const governor = randomUUID(),
    second = randomUUID(),
    operator = randomUUID();
  const env = {
    DB: f.pilot.binding,
    ENV: "development",
    ENVIRONMENT: "local-evidence",
    GOVERNOR_API_TOKEN: governor,
    STAFF_CREDENTIALS: JSON.stringify([
      { id: "op", role: "Operator", tokenSha256: await sha256(operator) },
      { id: "second", role: "Governor", tokenSha256: await sha256(second) },
    ]),
  } as Env;
  const call = (
    id = "",
    body?: object,
    token = governor,
    cursor = Number.MAX_SAFE_INTEGER,
  ) =>
    commerceExceptions(
      new Request(
        "http://localhost" +
          exceptionPath +
          (id ? "?id=" + id : "?receipts=" + cursor),
        {
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          method: body ? "POST" : "GET",
          body: body ? JSON.stringify(body) : undefined,
        },
      ),
      env,
    );
  const list = async () => (await call()).json();
  const detail = async (id: string) => (await call(id)).json();
  const missing = () => sql.exec("DELETE FROM marketplace_attempts");
  const restore = () =>
    sql
      .prepare("INSERT INTO marketplace_attempts VALUES(?,?,?)")
      .run(orderId, "linked", sessionId);
  return {
    ...f,
    call,
    list,
    detail,
    sql,
    missing,
    restore,
    operator,
    second,
    env,
  };
}
it("retains a renewal-labelled capture before an attempt; review and later linkage grant nothing", async () => {
  const f = await queue(),
    sport = sportsRehearsal();
  const msg = { id: "evt_renewal" };
  f.missing();
  for (let i = 0; i < 2; i++) expect((await f.notify(msg)).status).toBe(409);
  const { items } = await f.list();
  expect(items).toHaveLength(1);
  const { id } = items[0];
  const before = await f.detail(id);
  expect(before.state).toBe("UNLINKED");
  const calls = f.provider.mock.calls.length;
  expect(
    (await f.call(id, { disposition: "EVIDENCE_REQUIRED", previous: "" }))
      .status,
  ).toBe(201);
  expect(f.provider.mock.calls.length).toBe(calls);
  expect(f.events()).toEqual([]);
  f.restore();
  expect((await f.notify(msg)).status).toBe(200);
  expect((await f.notify(msg)).status).toBe(200);
  const after = await f.detail(id);
  expect(after).toMatchObject({
    state: "LINKED",
    receipt: before.receipt,
    received: before.received,
    evidence: [{ capture: "ch_test", attempt: orderId }],
    reviews: [{ actor: "governor", disposition: "EVIDENCE_REQUIRED" }],
  });
  expect(after.issues).toEqual(before.issues);
  expect(f.events()).toHaveLength(1);
  expect(
    (await f.report()).lineage.rows.find((r) => r.category === "settlement")
      ?.status,
  ).toBe("INCOMPLETE");
  expect(sport.model.inspect(sport.at)).toMatchObject({
    status: "PENDING",
    settlement: "UNVERIFIED",
    recognizedRevenue: null,
  });
});
it.each(["expired", "cancelled"])(
  "retains %s renewal references without restoring access",
  async (status) => {
    const f = await queue(),
      { model, event, at, offer } = sportsRehearsal();
    model.provision(event, at);
    if (status === "cancelled")
      model.decide("fixture-reviewer", "CANCELLED", at + 1);
    const t = at + offer.durationMs;
    f.missing();
    expect(model.inspect(t).status).toBe(status.toUpperCase());
    await f.notify({
      id: "evt_renewal_" + status,
      data: {
        object: {
          ...f.session,
          payment_intent: "pi_test",
          metadata: {
            orderId,
            priorOrder: event.orderId,
            priorOffer: event.offerId,
            renewalState: status,
          },
        },
      },
    });
    expect((await f.list()).items[0].state).toBe("UNLINKED");
    expect(
      model.permits(event.customer, event.orderId, "desk-analysis", t),
    ).toBe(false);
    model.decide("fixture-reviewer", "REVOKED", t);
    expect((await f.list()).items).toHaveLength(1);
  },
);
it("quarantines conflicting payloads, rejects unprivileged inspection and preserves a permanent hold", async () => {
  const f = await queue();
  f.missing();
  await f.notify();
  await f.notify({ created: now - 1 });
  const { items } = await f.list();
  expect(items.map((x: { state: string }) => x.state)).toEqual([
    "CONFLICT",
    "CONFLICT",
  ]);
  const { id } = items[0],
    body = { disposition: "PERMANENT_HOLD", previous: "" };
  for (const [token, status] of [
    [f.operator, 403],
    ["customer", 401],
  ] as const) {
    for (const r of [
      await f.call("", undefined, token),
      await f.call(id, undefined, token),
      await f.call(id, body, token),
    ])
      expect(r.status).toBe(status);
  }
  expect((await f.call(id, body)).status).toBe(201);
  const detail = await f.detail(id);
  expect(detail.state).toBe("held");
  expect(
    (
      await f.call(id, {
        disposition: "UNDER_REVIEW",
        previous: detail.reviews[0].id,
      })
    ).status,
  ).toBe(409);
  f.restore();
  expect((await f.notify()).status).toBe(409);
  expect(f.events()).toEqual([]);
});
it.each([
  { amount_total: 1 },
  { currency: "eur" },
  { client_reference_id: randomUUID() },
  { metadata: { orderId, customerId: "other" } },
])("rejects conflicting signed references %j", async (patch) => {
  const f = await queue();
  expect(
    (
      await f.notify({
        data: { object: { ...f.session, payment_intent: "pi_test", ...patch } },
      })
    ).status,
  ).toBe(409);
  expect((await f.list()).items[0].state).toBe("CONFLICT");
  expect(f.events()).toEqual([]);
});
it("preserves unlinked refund, dispute, closure, update and reinstatement through reordered matching", async () => {
  const f = await queue();
  f.charge.amount_refunded = 200;
  const dispute = {
    object: "dispute",
    id: "dp_test",
    payment_intent: "pi_test",
    charge: "ch_test",
    amount: 300,
    currency: "usd",
    livemode: false,
    status: "won",
  };
  const events = [
    "refunded",
    "dispute.closed",
    "dispute.funds_reinstated",
    "dispute.created",
    "dispute.updated",
  ].map((type, i) => ({
    id: "evt_case" + i,
    type: "charge." + type,
    data: { object: i ? dispute : f.charge },
  }));
  f.missing();
  for (const msg of events) expect((await f.notify(msg)).status).toBe(409);
  expect((await f.list()).items.map((i: { state: string }) => i.state)).toEqual(
    Array(5).fill("UNLINKED"),
  );
  f.restore();
  for (const msg of events.slice(0, 3))
    expect((await f.notify(msg)).status).toBe(200);
  expect((await f.list()).items.at(-1).state).toBe("LINKED_INCOMPLETE");
  await f.notify();
  expect(
    (await f.list()).items.find(
      (x: { kind: string }) => x.kind === "charge.dispute.closed",
    ).reason,
  ).toMatch(/Missing dispute/);
  await f.notify(events[3]);
  expect(
    (await f.list()).items.filter(
      (x: { state: string }) => x.state === "LINKED",
    ),
  ).toHaveLength(5);
});
it("pages without loss and never records unsigned events", async () => {
  const f = await queue();
  f.missing();
  await f.notify({}, 0, "invalid");
  expect((await f.list()).items).toEqual([]);
  for (let i = 0; i < 9; i++) await f.notify({ id: "evt_page" + i });
  const first = await f.list();
  expect(first.items).toHaveLength(8);
  const last = await (
    await f.call("", undefined, undefined, first.next)
  ).json();
  expect(last.items).toHaveLength(1);
  expect(last.items[0].id).toContain("evt_page0:");
});
it("keeps an ambiguous session lookup without a guessed order or leaked metadata", async () => {
  const f = await queue();
  f.provider.mockResolvedValueOnce(
    Response.json({
      has_more: false,
      data: [{ id: sessionId }, { id: "cs_test_other" }],
    }),
  );
  const result = await f.notify({
    type: "charge.refunded",
    data: { object: { ...f.charge, metadata: { note: "private-data" } } },
  });
  expect(result.status).toBe(409);
  const record = await f.detail((await f.list()).items[0].id);
  expect(record).toMatchObject({
    state: "CONFLICT",
    orderId: null,
    receipt: { charge: "ch_test" },
  });
  expect(JSON.stringify(record)).not.toContain("private-data");
  expect(f.events()).toEqual([]);
});
it("keeps the receipt through a failed lookup and restores linkage on valid replay", async () => {
  const f = await queue();
  f.provider.mockRejectedValueOnce(Error("synthetic timeout"));
  expect((await f.notify()).status).toBe(503);
  const { id } = (await f.list()).items[0];
  expect((await f.detail(id)).state).toBe("UNLINKED");
  expect((await f.notify()).status).toBe(200);
  expect((await f.detail(id)).state).toBe("LINKED");
});

import {
  evidenceWitness,
  verifyWitness,
} from "../../apps/worker/src/receipt-queue";
const finding = { previous: "", disposition: "UNDER_REVIEW" };
const freeze = { ...finding, disposition: "PERMANENT_HOLD" };
it("anchors filtered pages across arrivals and counts overlapping receipt states", async () => {
  const f = await queue();
  f.missing();
  for (let i = 0; i < 12; i++) await f.notify({ id: "evt_window" + i });
  const page = async (before: number, token?: string) =>
    commerceExceptions(
      new Request(
        "http://localhost" +
          exceptionPath +
          "?tag=UNLINKED&kind=Payment%20evidence&receipts=" +
          before,
        { headers: { Authorization: "Bearer " + (token ?? f.second) } },
      ),
      f.env,
    );
  const first = await (await page(Number.MAX_SAFE_INTEGER)).json();
  expect(first.metrics).toMatchObject({
    total: 12,
    counts: { UNLINKED: 12, CANDIDATE: 12, AWAITING_REVIEW: 12 },
  });
  expect(first.metrics.oldest).toBeTruthy();
  await f.notify({ id: "evt_arrival" });
  const end = await (await page(first.next)).json();
  expect(end.items).toHaveLength(4);
  expect(new Set([...first.items, ...end.items].map((i) => i.id)).size).toBe(
    12,
  );
  expect((await (await page(first.items[0].seq + 1)).json()).items).toEqual(
    first.items,
  );
  expect((await page(first.next, f.operator)).status).toBe(403);
  expect((await page(first.next, "customer")).status).toBe(401);
});
it("rejects stale B then orders both reviewers after refresh", async () => {
  const f = await queue();
  f.missing();
  await f.notify();
  const { id } = (await f.list()).items[0];
  const [a, b] = await Promise.all([
    f.detail(id),
    f.call(id, undefined, f.second).then((r) => r.json()),
  ]);
  expect(a.reviews).toEqual(b.reviews);
  expect((await f.call(id, finding)).status).toBe(201);
  expect((await f.call(id, freeze, f.second)).status).toBe(409);
  const previous = (await f.detail(id)).reviews[0].id;
  expect(
    (await f.call(id, { previous, disposition: "EVIDENCE_REQUIRED" }, f.second))
      .status,
  ).toBe(201);
  expect((await f.detail(id)).reviews.map((r: any) => r.actor)).toEqual([
    "second",
    "governor",
  ]);
  expect((await f.list()).metrics.counts.EVIDENCE_REQUIRED).toBe(1);
});
it("serializes simultaneous duplicate reviews", async () => {
  const f = await queue();
  await f.notify();
  const { id } = (await f.list()).items[0];
  expect(
    (await Promise.all([f.call(id, finding), f.call(id, finding, f.second)]))
      .map((r) => r.status)
      .sort(),
  ).toEqual([201, 409]);
  expect((await f.detail(id)).reviews).toHaveLength(1);
});
it("blocks a journal commit when a hold wins during lookup", async () => {
  const f = await queue();
  f.provider.mockImplementationOnce(async () => {
    const { id } = (await f.list()).items[0];
    expect((await f.call(id, freeze)).status).toBe(201);
    return Response.json(f.session);
  });
  expect((await f.notify()).status).toBe(409);
  expect(f.events()).toHaveLength(0);
  expect((await f.list()).metrics.counts.PERMANENT_HOLD).toBe(1);
});
it("detects journal changes during review and reopens on conflicting evidence", async () => {
  const f = await queue();
  f.missing();
  await f.notify();
  const { id, version } = (await f.list()).items[0];
  f.restore();
  await Promise.all([f.notify(), f.notify()]);
  expect(f.events()).toHaveLength(1);
  expect((await f.call(id, { ...finding, version })).status).toBe(409);
  expect((await f.list()).metrics.counts).toMatchObject({
    REPLAY: 1,
    RECONCILED: 1,
  });
  await f.notify({ created: now - 1 });
  expect((await f.list()).metrics.counts).toMatchObject({
    CONFLICT: 2,
    RECONCILED: 0,
  });
  expect((await f.call(id, freeze)).status).toBe(201);
  expect(f.events()).toHaveLength(1);
});
it("survives interrupted audit, classification, journal and refresh without changing original", async () => {
  const f = await queue();
  f.provider.mockRejectedValueOnce(Error("interrupt"));
  await f.notify();
  const { id, tags } = (await f.list()).items[0];
  expect(tags).toContain("RECOVERY_REQUIRED");
  const original = await f.detail(id);
  const witness = await evidenceWitness(f.pilot.binding);
  f.sql.exec(
    "CREATE TRIGGER interrupt BEFORE INSERT ON access_audit WHEN new.action LIKE 'commerce.exception.review:%' BEGIN SELECT RAISE(ABORT,'stop'); END",
  );
  expect((await f.call(id, finding)).status).toBe(503);
  expect((await f.detail(id)).reviews).toEqual([]);
  f.sql.exec(
    "DROP TRIGGER interrupt; CREATE TRIGGER interrupted BEFORE INSERT ON marketplace_attempt_events BEGIN SELECT RAISE(ABORT,'stop'); END",
  );
  await f.call(id, finding);
  expect((await f.notify()).status).toBe(503);
  f.sql.exec("DROP TRIGGER interrupted");
  expect((await f.notify()).status).toBe(200);
  expect(await f.detail(id)).toMatchObject({
    receipt: original.receipt,
    received: original.received,
    relation: "LINKED",
    reviews: [{ actor: "governor" }],
  });
  expect((await verifyWitness(f.pilot.binding, witness)).state).toBe(
    "PRESERVED",
  );
});
it("flags changed projection, journal and orphaned review on a damaged fixture copy", async () => {
  const f = await queue();
  await f.notify();
  const { id } = (await f.list()).items[0];
  await f.call(id, finding);
  const witness = await evidenceWitness(f.pilot.binding);
  f.sql.exec(
    "UPDATE access_audit SET resource=json_set(resource,'$.amount',1) WHERE action='commerce.test.receipt'",
  );
  expect((await f.detail(id)).tags).toContain("RECOVERY_REQUIRED");
  f.sql.exec(
    "UPDATE marketplace_attempt_events SET evidence='{}'; UPDATE access_audit SET resource='commerce.exception:receipt:missing' WHERE action LIKE 'commerce.exception.review:%'",
  );
  expect((await f.list()).metrics.orphanReviews).toBe(1);
  expect((await verifyWitness(f.pilot.binding, witness)).changed).toHaveLength(
    3,
  );
});
it("holds refund and dispute observations without changing capture lineage or settlement", async () => {
  const f = await queue();
  await f.notify();
  const before = await f.report();
  for (const type of ["charge.refunded", "charge.dispute.created"]) {
    await f.notify({
      type,
      id: "evt_" + type.replaceAll(".", "_"),
      data: {
        object:
          type === "charge.refunded"
            ? { ...f.charge, currency: "eur" }
            : {
                object: "dispute",
                id: "dp_case",
                charge: "ch_test",
                payment_intent: "pi_test",
                amount: 100,
                currency: "eur",
                livemode: false,
              },
      },
    });
    const { id } = (await f.list()).items[0];
    expect(id).toContain("evt_" + type.replaceAll(".", "_") + ":");
    expect((await f.call(id, freeze)).status).toBe(201);
  }
  expect(await f.report()).toEqual(before);
  expect(
    before.lineage.rows.find((r) => r.category === "settlement")?.status,
  ).toBe("INCOMPLETE");
  expect(f.events().map((e) => e.state)).toEqual(["captured"]);
});
it("reproduces the signed body digest and detects an incomplete recovery copy", async () => {
  const f = await queue();
  const raw = JSON.stringify({
    id: "evt_test",
    type: "checkout.session.completed",
    livemode: false,
    created: now,
    data: { object: { ...f.session, payment_intent: "pi_test" } },
  });
  await f.notify();
  const { id } = (await f.list()).items[0];
  expect((await f.detail(id)).receipt.digest).toBe(await sha256(raw));
  await f.call(id, finding);
  const baseline = await evidenceWitness(f.pilot.binding);
  const empty = await queue();
  expect(await verifyWitness(empty.pilot.binding, baseline)).toMatchObject({
    state: "RECOVERY_REQUIRED",
    changed: ["audit:1", "journal:1", "audit:2"],
  });
});
it("preserves unresolved history across refresh failure and competing investigation and hold", async () => {
  const f = await queue();
  f.missing();
  await f.notify();
  const { id } = (await f.list()).items[0];
  const previous = (await (await f.call(id, finding)).json()).id;
  const before = await f.report().catch(() => null);
  const [hold, competing] = await Promise.all([
    f.call(id, { ...freeze, previous }),
    f.call(id, { previous, disposition: "ESCALATED" }, f.second),
  ]);
  expect([hold.status, competing.status].sort()).toEqual([201, 409]);
  const bind = f.pilot.binding.prepare;
  f.pilot.binding.prepare = () => {
    throw Error("offline");
  };
  expect((await f.call()).status).toBe(503);
  f.pilot.binding.prepare = bind;
  const detail = await f.detail(id);
  expect(detail.reviews).toHaveLength(2);
  expect(detail.reviews[1].id).toBe(previous);
  expect(detail.issues).toHaveLength(1);
  expect(before).toBeNull();
  expect(f.events()).toEqual([]);
});
it("refuses truncated totals beyond the local evidence window", async () => {
  const f = await queue();
  f.sql
    .exec(`WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<10001)
 INSERT INTO access_audit(id,actor,action,resource,status) SELECT 'r'||i,'sandbox-receiver','commerce.test.replay','receipt:demo',200 FROM n`);
  expect((await f.call()).status).toBe(503);
});
