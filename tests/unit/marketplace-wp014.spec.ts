import { afterEach, describe, expect, it, vi } from "vitest";
import adapter from "../../apps/customer-payments/src/index";
import { recoverAttempts } from "../../apps/worker/src/marketplace-reconciliation";
import type { Env } from "../../apps/worker/src/types";

const order = "6f3c9e8d-91f0-4521-8b46-77592dbe3ec1";
const buyer = "customer:" + "a".repeat(64);
const session = "cs_test_original";
const returnUrl = "https://market.test/account?order=" + order;
const stored = {
  order_id: order,
  customer_id: buyer,
  session_id: session,
  session_url: null,
  amount: 1299,
  currency: "USD",
  return_url: returnUrl,
  title: "Book",
  created_at: 0,
};
const evidence = {
  id: session,
  livemode: false,
  client_reference_id: order,
  metadata: { orderId: order },
  amount_total: 1299,
  currency: "usd",
  status: "complete",
  payment_status: "paid",
  payment_intent: {
    livemode: false,
    status: "succeeded",
    latest_charge: {
      id: "ch_fixture",
      livemode: false,
      paid: true,
      status: "succeeded",
      amount: 1299,
      amount_captured: 1299,
      currency: "usd",
      captured: true,
      refunded: false,
      amount_refunded: 0,
    },
  },
};

function fixture(row: typeof stored | null, provider: object = evidence) {
  const db = {
    prepare: vi.fn((sql: string) => ({
      bind: (...args: unknown[]) => ({
        first: async () =>
          args[0] === (sql.includes("WHERE session_id") ? row?.session_id : row?.order_id) ? row : null,
        run: async () => ({}),
      }),
    })),
  };
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    expect(new URL(url).pathname).toBe("/v1/checkout/sessions/" + session);
    expect(init?.method).toBeUndefined();
    return Response.json(provider);
  });
  vi.stubGlobal("fetch", fetcher);
  const config = {
    DB: db as unknown as D1Database,
    MARKETPLACE_ORIGIN: "https://market.test",
    STRIPE_SECRET_KEY: "sk_test_synthetic",
  };
  return {
    fetcher,
    request: (path: string, init?: RequestInit) =>
      adapter.fetch(new Request("https://payments.internal" + path, init), config),
  };
}

afterEach(() => vi.unstubAllGlobals());
describe("private payment evidence", () => {
  it("retains capture ID and order/session association only after verification", async () => {
    const f = fixture(stored);
    expect(await (await f.request("/payments/" + session)).json()).toMatchObject({
      orderId: order,
      sessionId: session,
      captureId: "ch_fixture",
      status: "paid",
    });
  });
  it("recovers the saved ID on repeat reads even when no URL exists", async () => {
    const f = fixture(stored, {
      ...evidence,
      status: "open",
      payment_status: "unpaid",
    });
    for (let i = 0; i < 2; i++)
      expect(await (await f.request("/receipts/" + order)).json()).toMatchObject({
        matches: [{ id: session, orderId: order, customerId: buyer, url: null }],
      });
    expect(f.fetcher).toHaveBeenCalledTimes(2);
    expect(await (await f.request("/payments/" + session)).json()).not.toHaveProperty("captureId");
  });
  it("does not create when retrying without a URL or with a different buyer", async () => {
    const f = fixture(stored);
    for (const customerId of [buyer, "customer:" + "b".repeat(64)]) {
      const r = await f.request("/checkout", {
        method: "POST",
        headers: { "Idempotency-Key": order },
        body: JSON.stringify({
          orderId: order,
          customerId,
          amount: 1299,
          currency: "USD",
          title: "Book",
          returnUrl,
        }),
      });
      expect(r.status).toBe(409);
    }
    expect(f.fetcher).not.toHaveBeenCalled();
  });
  it("holds unknown evidence without a provider call", async () => {
    const f = fixture(null);
    expect(await (await f.request("/receipts/" + order)).json()).toEqual({
      testMode: true,
      matches: [],
    });
    expect((await f.request("/payments/" + session)).status).toBe(404);
    expect(f.fetcher).not.toHaveBeenCalled();
  });
  it.each([
    { client_reference_id: "different" },
    { metadata: {} },
    { amount_total: 1 },
    { payment_intent: null },
    { livemode: true },
  ])("fails closed on inconsistent capture evidence %j", async (invalid) => {
    const f = fixture(stored, { ...evidence, ...invalid });
    expect((await f.request("/payments/" + session)).status).toBe(503);
  });
});

async function reconcile(response: Response) {
  const attempt = {
    id: order,
    customer_id: buyer,
    price_minor: 1299,
    currency: "USD",
    accepted_terms: '{"releaseTitle":"Book"}',
    checkout_return_url: returnUrl,
    provider_ref: null,
    observed_ref: null,
    state: "unknown",
  };
  const prepared: { sql: string; args: unknown[] }[] = [];
  const db = {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          const call = { sql, args };
          prepared.push(call);
          return {
            call,
            all: async () => ({
              results: sql.includes("a.state NOT IN") ? [attempt] : [],
            }),
            first: async () => ({ id: order }),
            run: async () => ({}),
          };
        },
      };
    },
    batch: vi.fn(async (stmts: { call: { args: unknown[] } }[]) => [
      { results: [{ state: stmts[0].call.args[1] ? "conflict" : "observed" }] },
    ]),
  };
  const fetcher = vi.fn(async () => response);
  await recoverAttempts({
    ENVIRONMENT: "staging",
    DB: db,
    PAYMENTS: { fetch: fetcher },
  } as unknown as Env);
  expect(fetcher.mock.calls).toHaveLength(1);
  const events = prepared
    .filter((x) => x.sql.includes("INSERT INTO marketplace_attempt_events"))
    .map((x) => x.args);
  const linked = prepared.some((x) => x.sql.includes("UPDATE marketplace_orders SET provider_ref"));
  return { events, linked };
}

const match = (i: number) => ({
  id: "cs_test_" + String(i).padStart(4, "0"),
  orderId: order,
  customerId: buyer,
  amount: 1299,
  currency: "USD",
  title: "Book",
  returnUrl,
  url: null,
});
describe("candidate evidence", () => {
  it.each([11, 1024])("archives all %i candidates in stable order and holds conflicts", async (count) => {
    const matches = Array.from({ length: count }, (_, i) => ({ id: match(i).id })).reverse();
    const r = await reconcile(Response.json({ testMode: true, matches }));
    expect(JSON.parse(r.events[0][1] as string)).toMatchObject({
      candidates: matches.map((m) => m.id).sort(),
      receivedCount: count,
      outcome: "conflict",
    });
    expect(r.linked).toBe(false);
  });
  it("holds and counts repeated IDs without picking a matching candidate", async () => {
    const r = await reconcile(Response.json({ testMode: true, matches: [match(1), match(1), null] }));
    expect(JSON.parse(r.events[0][1] as string)).toMatchObject({
      receivedCount: 3,
      duplicateCount: 1,
      invalidCount: 1,
    });
    expect(r.linked).toBe(false);
  });
  it.each([{ hasMore: true }, { nextCursor: "page2" }, { complete: false }])(
    "holds incomplete results %j",
    async (partial) => {
      const r = await reconcile(Response.json({ testMode: true, matches: [match(1)], ...partial }));
      expect(JSON.parse(r.events[0][1] as string)).toMatchObject({
        outcome: "incomplete",
      });
      expect(r.linked).toBe(false);
    },
  );
  it("holds oversized candidate counts and byte streams", async () => {
    const r = await reconcile(
      Response.json({
        testMode: true,
        matches: Array.from({ length: 1025 }, (_, i) => ({ id: match(i).id })),
      }),
    );
    expect(r.events[0][1]).toBe("lookup_incomplete");
    expect(JSON.parse(r.events[0][2] as string).receivedCount).toBe(1025);
    expect(r.linked).toBe(false);
    const large = await reconcile(new Response(" ".repeat(256 * 1024 + 1)));
    expect(JSON.parse(large.events[0][1] as string).outcome).toBe("incomplete");
    expect(large.linked).toBe(false);
  });
  it("links one exact match without a checkout URL", async () => {
    const r = await reconcile(Response.json({ testMode: true, matches: [match(1)] }));
    expect(r.linked).toBe(true);
  });
});
