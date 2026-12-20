import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import adapter from "../../apps/customer-payments/src/index";
import { sha256 } from "../../apps/worker/src/access";
import { randomToken } from "../../apps/worker/src/customer-auth";
import market from "../../apps/worker/src/marketplace-worker";
import type { Env } from "../../apps/worker/src/types";

const bindings = env as unknown as Env & {
  OTHER_DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
  TEST_PAYMENT_MIGRATIONS: D1Migration[];
};
const db = bindings.DB;
const adapterDb = bindings.OTHER_DB;
const origin = "https://market.test";
const testConfig = { DB: adapterDb, MARKETPLACE_ORIGIN: origin, STRIPE_SECRET_KEY: "sk_test_fixture" };

beforeAll(async () => {
  await applyD1Migrations(db, bindings.TEST_MIGRATIONS);
  await applyD1Migrations(adapterDb, bindings.TEST_PAYMENT_MIGRATIONS);
});
afterEach(() => vi.unstubAllGlobals());

async function fixture() {
  const release = crypto.randomUUID();
  const buyer = `customer:${await sha256(release)}`;
  const foreign = `customer:${await sha256(`foreign:${release}`)}`;
  const token = randomToken(), foreignToken = randomToken();
  await db.batch([
    db.prepare("UPDATE marketplace_offers SET qualification='blocked',revision=revision+1 WHERE qualification='eligible'"),
    db.prepare("INSERT INTO products(id,name,stage) VALUES(?,'Fixture','Published')").bind(release),
    db.prepare("INSERT INTO marketplace_creators(id,slug,name) VALUES(?,?,'Creator')").bind(release, release),
    db.prepare(`INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref)
      VALUES(?,?,?,'Fixture','Synthetic','media',?,1299,'USD','artifact','digest','fixture-ref')`).bind(release, release, release, release),
    db.prepare("INSERT INTO marketplace_offers(id,release_id,qualification,starts_at,ends_at) VALUES(?,?,'eligible',0,?)")
      .bind(release, release, Date.now() + 600_000),
    db.prepare("INSERT INTO customer_accounts(id,identity_subject,name) VALUES(?,?,'Buyer'),(?,?,'Other')")
      .bind(buyer, buyer, foreign, foreign),
    db.prepare("INSERT INTO customer_sessions VALUES(?,?,?),(?,?,?)")
      .bind(await sha256(token), buyer, Date.now() + 600_000, await sha256(foreignToken), foreign, Date.now() + 600_000),
  ]);

  // State belongs to the fake upstream, not the Worker or adapter database.
  const sessions = new Map<string, { id: string; order: string; payload: string }>();
  let loseUpstreamReply = false;
  let expired = false;
  const upstream = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    expect(url.origin).toBe("https://api.stripe.com");
    if (url.pathname === "/v1/checkout/sessions" && init?.method === "POST") {
      const key = new Headers(init.headers).get("Idempotency-Key")!;
      const form = new URLSearchParams(String(init.body));
      expect(form.get("client_reference_id")).toBe(key);
      expect(form.get("line_items[0][price_data][unit_amount]")).toBe("1299");
      expect(form.get("line_items[0][price_data][currency]")).toBe("usd");
      const payload = form.toString();
      const saved = sessions.get(key) ?? { id: "cs_test_" + crypto.randomUUID().replaceAll("-", ""), order: key, payload };
      expect(payload).toBe(saved.payload);
      sessions.set(key, saved);
      if (loseUpstreamReply) {
        loseUpstreamReply = false;
        throw new Error("Synthetic upstream response dropped after create");
      }
      return Response.json({ id: saved.id, url: `https://checkout.stripe.com/c/pay/${saved.id}`, livemode: false });
    }
    const session = [...sessions.values()].find(s => url.pathname === `/v1/checkout/sessions/${s.id}`);
    if (!session) return new Response(null, { status: 404 });
    return Response.json({ id: session.id, livemode: false, client_reference_id: session.order,
      metadata: { orderId: session.order }, amount_total: 1299, currency: "usd",
      payment_status: "unpaid", status: expired ? "expired" : "open" });
  });
  vi.stubGlobal("fetch", upstream);

  const binding = vi.fn((url: string, init?: RequestInit) => adapter.fetch(new Request(url, init), testConfig));
  const config = { ...bindings, ENVIRONMENT: "staging", MARKETPLACE_ORIGIN: origin, ALLOWED_ORIGINS: origin,
    PAYMENTS: { fetch: binding } as unknown as Fetcher };
  const request = (path: string, body?: object, auth = token) =>
    market.fetch(new Request(origin + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { Origin: origin, Cookie: `max_session=${auth}`, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), config);
  const quote = await request("/api/offers/review", { releaseId: release });
  expect(quote.status).toBe(201);
  const { reviewRef } = await quote.json() as { reviewRef: string };
  const orderBody = { releaseId: release, reviewRef };
  const acceptance = await request("/api/orders", orderBody);
  expect(acceptance.status).toBe(201);
  const { id } = await acceptance.json() as { id: string };
  const row = () => db.prepare("SELECT * FROM marketplace_orders WHERE id=?").bind(id).first();
  const initial = await row();
  const path = `/api/orders/${id}/checkout`;
  const checkout = () => request(path, {});
  const ledger = () => adapterDb.prepare("SELECT session_id FROM checkout_sessions WHERE order_id=?").bind(id).first("session_id");
  const preserve = async (ref: string | null = null, status = "pending") => {
    expect(await row()).toMatchObject({ id, status, provider_ref: ref, customer_id: buyer,
      accepted_at: initial?.accepted_at, accepted_terms: initial?.accepted_terms,
      review_ref_hash: initial?.review_ref_hash, release_id: release, price_minor: 1299, currency: "USD" });
    expect(await db.prepare("SELECT count(*) FROM customer_library WHERE customer_id=?").bind(buyer).first("count(*)")).toBe(0);
  };
  return { id, path, buyer, foreign, foreignToken, release, config, request, checkout, ledger, preserve, binding, upstream, sessions,
    acceptedReplay: () => request("/api/orders", orderBody),
    dropUpstream: () => { loseUpstreamReply = true; }, expire: () => { expired = true; } };
}

async function unconfirmed(response: Response, orderId: string) {
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({ code: "CHECKOUT_UNCONFIRMED", orderId });
}

it("preserves an unlinked pending order when upstream creates a session but drops the reply; explicit retry uses the same key", async () => {
  const f = await fixture();
  f.dropUpstream();
  await unconfirmed(await f.checkout(), f.id);
  expect(f.sessions.size).toBe(1);
  const session = f.sessions.get(f.id)!;
  expect(await f.ledger()).toBeNull();
  await f.preserve();
  expect(await (await f.acceptedReplay()).json()).toEqual({ id: f.id, status: "pending", replayed: true });
  expect(f.upstream).toHaveBeenCalledTimes(1);
  expect((await f.checkout()).status).toBe(200);
  expect(f.upstream).toHaveBeenCalledTimes(2);
  expect([...f.sessions.values()]).toEqual([session]);
  await f.preserve(session.id);
});

it.each(["Marketplace", "adapter"])("retains the original order after a %s reference write failure", async boundary => {
  const f = await fixture();
  const target = boundary === "Marketplace" ? db : adapterDb;
  const update = boundary === "Marketplace" ? "provider_ref ON marketplace_orders" : "session_id ON checkout_sessions";
  await target.prepare(`CREATE TRIGGER fixture_fail_reference BEFORE UPDATE OF ${update} BEGIN SELECT RAISE(ABORT,'synthetic reference write failure'); END`).run();
  try {
    await unconfirmed(await f.checkout(), f.id);
    expect(f.sessions.size).toBe(1);
    expect(await f.ledger()).toBe(boundary === "Marketplace" ? f.sessions.get(f.id)!.id : null);
    await f.preserve();
  } finally {
    await target.prepare("DROP TRIGGER fixture_fail_reference").run();
  }
  expect((await f.checkout()).status).toBe(200);
  expect(f.sessions.size).toBe(1);
  expect(f.upstream).toHaveBeenCalledTimes(boundary === "Marketplace" ? 1 : 2);
  await f.preserve(f.sessions.get(f.id)!.id);
});

it("holds a concurrent retry and times out after the adapter persisted a provider session", async () => {
  const f = await fixture();
  let entered!: () => void;
  const savedAtAdapter = new Promise<void>(resolve => { entered = resolve; });
  f.binding.mockImplementationOnce(async (url, init) => {
    expect((await adapter.fetch(new Request(url, init), testConfig)).status).toBe(200);
    entered();
    const signal = init!.signal!;
    if (signal.aborted) throw signal.reason;
    return new Promise<Response>((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  });
  const pending = f.checkout();
  await savedAtAdapter;
  const retry = await f.checkout();
  expect(retry.status).toBe(409);
  await unconfirmed(await pending, f.id);
  expect(await f.ledger()).toBe(f.sessions.get(f.id)!.id);
  await f.preserve();
  expect(f.upstream).toHaveBeenCalledTimes(1);
}, 16_000);

it("does not substitute a conflicting second session reference or process duplicate notifications", async () => {
  const f = await fixture();
  expect((await f.checkout()).status).toBe(200);
  const original = f.sessions.get(f.id)!.id;
  f.binding.mockImplementationOnce(async () => {
    // Model a provider that violates its idempotency contract and creates a second session.
    const duplicate = { ...f.sessions.get(f.id)!, id: "cs_test_conflicting" };
    f.sessions.set("fixture-duplicate", duplicate);
    return Response.json({ id: duplicate.id, testMode: true,
      url: `https://checkout.stripe.com/c/pay/${duplicate.id}` });
  });
  expect((await f.checkout()).status).toBe(409);
  for (let i = 0; i < 2; i++) {
    const event = { id: "evt_fixture", type: "checkout.session.completed", orderId: f.id };
    expect((await adapter.fetch(new Request("https://payments.internal/webhook", {
      method: "POST", body: JSON.stringify(event),
    }), testConfig)).status).toBe(404);
    expect((await f.request("/api/payments/webhook", event)).status).toBe(404);
  }
  await f.preserve(original);
  expect([...f.sessions.values()].map(({ id, order }) => ({ id, order }))).toEqual([
    { id: original, order: f.id }, { id: "cs_test_conflicting", order: f.id },
  ]);
  expect(f.upstream).toHaveBeenCalledTimes(1);
  // Marketplace held the second response but cannot cancel the provider-side duplicate.
});

it("cannot reconcile an unlinked attempt; history stays scoped and only a later linked provider failure changes status", async () => {
  const f = await fixture();
  f.binding.mockImplementationOnce(async (url, init) => {
    expect((await adapter.fetch(new Request(url, init), testConfig)).status).toBe(200);
    throw new Error("Synthetic adapter reply dropped after save");
  });
  await unconfirmed(await f.checkout(), f.id);
  expect((await (await f.request("/api/orders")).json())).toEqual([expect.objectContaining({ id: f.id, status: "pending" })]);
  expect(await (await f.request("/api/orders", undefined, f.foreignToken)).json()).toEqual([]);
  expect((await f.request(f.path, {}, f.foreignToken)).status).toBe(404);
  expect(await (await f.request(`/api/orders/${f.id}`)).json()).toEqual({ id: f.id, status: "pending" });
  const ctx = createExecutionContext();
  await market.scheduled({} as ScheduledController, f.config, ctx);
  await waitOnExecutionContext(ctx);
  expect(f.binding.mock.calls.map(([url]) => url)).not.toContain(`https://payments.internal/payments/${await f.ledger()}`);
  expect(f.binding.mock.calls.filter(([url]) => url.endsWith("/checkout"))).toHaveLength(1);
  await f.preserve();
  expect((await f.checkout()).status).toBe(200);
  f.expire();
  expect(await (await f.request(`/api/orders/${f.id}`)).json()).toEqual({ id: f.id, status: "failed" });
  await f.preserve(f.sessions.get(f.id)!.id, "failed");
});
