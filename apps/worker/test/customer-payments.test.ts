import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../../customer-payments/src/index";
import marketplaceWorker from "../src/marketplace-worker";
import { sha256 } from "../src/access";
import type { Env } from "../src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[]; TEST_PAYMENT_MIGRATIONS: D1Migration[] };
const config = { DB: bindings.DB, STRIPE_SECRET_KEY: "sk_test_synthetic", MARKETPLACE_ORIGIN: "https://market.test" };
let orderId: string, sessionId: string;
const fixture = (orderId:string) => ({ orderId, customerId: `customer:${"a".repeat(64)}`, amount: 1299, currency: "USD", title: "Book", returnUrl: `https://market.test/account?order=${orderId}` });
let input: ReturnType<typeof fixture>;
const checkout = (body: unknown = input, key = orderId, cfg = config) => worker.fetch(new Request("https://payments.internal/checkout", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify(body) }), cfg);
const check = () => worker.fetch(new Request(`https://payments.internal/payments/${sessionId}`), config);

beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await applyD1Migrations(bindings.DB, bindings.TEST_PAYMENT_MIGRATIONS);
});
// Preserve the immutable sandbox ledger and its checkout foreign keys.
beforeEach(() => {
  orderId = crypto.randomUUID();
  sessionId = "cs_test_" + orderId.replaceAll("-", "");
  input = fixture(orderId);
});
afterEach(() => vi.unstubAllGlobals());

describe("Stripe test checkout", () => {
  it("reuses a session and verifies payment and refund evidence", async () => {
    let refunded = 0, mismatch = false, unavailable = false;
    const upstream = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        const form = new URLSearchParams(String(init.body));
        expect(new Headers(init.headers).get("Idempotency-Key")).toBe(orderId);
        expect(form.get("line_items[0][price_data][unit_amount]")).toBe("1299");
        expect(form.get("success_url")).toBe(input.returnUrl);
        return Response.json({ id: sessionId, url: `https://checkout.stripe.com/c/pay/${sessionId}`, livemode: false });
      }
      if (unavailable) return new Response(null, { status: 503 });
      return Response.json({ id: sessionId, livemode: false, client_reference_id: orderId, metadata: { orderId }, amount_total: 1299, currency: "usd", status: "complete", payment_status: "paid", payment_intent: { livemode: false, status: "succeeded", latest_charge: { id: "ch_fixture", livemode: false, status: "succeeded", paid: true, amount: 1299, currency: "usd", captured: true, amount_captured: 1299, refunded: mismatch || refunded === 1299, amount_refunded: refunded } } });
    });
    vi.stubGlobal("fetch", upstream);
    expect(await (await checkout()).json()).toMatchObject({ id: sessionId });
    expect(await (await checkout()).json()).toMatchObject({ id: sessionId });
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(await (await check()).json()).toEqual({
      orderId, amount: 1299, currency: "USD", status: "paid", testMode: true,
      sessionId: sessionId, captureId: "ch_fixture",
    });
    for (refunded of [100, 100, 400]) {
      expect(await (await check()).json()).toMatchObject({ amount: 1299, status: "paid" });
    }
    mismatch = true;
    expect((await check()).status).toBe(503);
    mismatch = false;
    for (refunded of [-1, 1.5, 1300]) expect((await check()).status).toBe(503);
    refunded = 1299;
    unavailable = true;
    expect((await check()).status).toBe(503);
    unavailable = false;
    expect(await (await check()).json()).toMatchObject({ status: "refunded" });
  });

  it("rejects live keys, external return URLs and changed order details", async () => {
    const upstream = vi.fn(); vi.stubGlobal("fetch", upstream);
    expect((await checkout(input, orderId, { ...config, STRIPE_SECRET_KEY: "sk_live_forbidden" })).status).toBe(503);
    expect((await checkout({ ...input, returnUrl: `https://evil.test/account?order=${orderId}` })).status).toBe(400);
    await bindings.DB.prepare("INSERT INTO checkout_sessions(order_id,customer_id,amount,currency,title,return_url,created_at) VALUES (?,?,?,?,?,?,?)").bind(orderId, input.customerId, 1299, "USD", "Book", input.returnUrl, Date.now()).run();
    expect((await checkout({ ...input, amount: 1 })).status).toBe(409);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("fails closed when Stripe evidence does not match", async () => {
    await bindings.DB.prepare("INSERT INTO checkout_sessions(order_id,customer_id,amount,currency,title,return_url,created_at,session_id,session_url) VALUES (?,?,?,?,?,?,?,?,?)").bind(orderId, input.customerId, 1299, "USD", "Book", input.returnUrl, Date.now(), sessionId, `https://checkout.stripe.com/c/pay/${sessionId}`).run();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ id: sessionId, livemode: false, client_reference_id: orderId, metadata: { orderId }, amount_total: 1, currency: "usd", payment_status: "paid" })));
    expect((await check()).status).toBe(503);
  });

  it("does not retry an ambiguous request after the idempotency window", async () => {
    await bindings.DB.prepare("INSERT INTO checkout_sessions(order_id,customer_id,amount,currency,title,return_url,created_at) VALUES (?,?,?,?,?,?,?)").bind(orderId, input.customerId, 1299, "USD", "Book", input.returnUrl, Date.now() - 24 * 60 * 60 * 1000).run();
    const upstream = vi.fn(); vi.stubGlobal("fetch", upstream);
    expect((await checkout()).status).toBe(409);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("connects the Marketplace to the adapter without granting access before Stripe confirms payment", async () => {
    const token = "b".repeat(64), user = `customer:${"a".repeat(64)}`;
    await bindings.DB.batch([
      bindings.DB.prepare("INSERT INTO products(id,name,stage) VALUES ('book','Book','Published')"),
      bindings.DB.prepare("INSERT INTO marketplace_creators(id,slug,name,bio) VALUES ('author','author','Author','Test')"),
      bindings.DB.prepare("INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref) VALUES ('book-release','book','book','Book','Test book','media','author',1299,'USD','https://test.invalid/book',?,'private')").bind("a".repeat(64)),
      bindings.DB.prepare("INSERT INTO marketplace_offers(id,release_id,qualification,starts_at,ends_at) VALUES('offer','book-release','eligible',0,?)").bind(Date.now()+600000),
      bindings.DB.prepare("INSERT INTO customer_accounts(id,identity_subject,name) VALUES (?, 'subject', 'Customer')").bind(user),
      bindings.DB.prepare("INSERT INTO customer_sessions VALUES (?,?,?)").bind(await sha256(token), user, Date.now() + 60000),
    ]);
    let createdOrder = "", paid = false, refunded = 0;
    vi.stubGlobal("fetch", vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") {
        createdOrder = new URLSearchParams(String(init.body)).get("client_reference_id")!;
        return Response.json({ id: sessionId, url: `https://checkout.stripe.com/c/pay/${sessionId}`, livemode: false });
      }
      return Response.json({ id: sessionId, livemode: false, client_reference_id: createdOrder, metadata: { orderId: createdOrder }, amount_total: 1299, currency: "usd", status: paid ? "complete" : "open", payment_status: paid ? "paid" : "unpaid", payment_intent: paid ? { livemode: false, status: "succeeded", latest_charge: { id: "ch_fixture", livemode: false, status: "succeeded", paid: true, amount: 1299, currency: "usd", captured: true, amount_captured: 1299, refunded: refunded === 1299, amount_refunded: refunded } } : null });
    }));
    const payments = { fetch: (url: string, init?: RequestInit) => worker.fetch(new Request(url, init), config) } as unknown as Fetcher;
    const marketEnv = { ...bindings, MARKETPLACE_ORIGIN: "https://market.test", ALLOWED_ORIGINS: "https://market.test", ENVIRONMENT: "staging", PAYMENTS: payments };
    const market = (path: string, init: RequestInit = {}) => marketplaceWorker.fetch(new Request(`https://market.test${path}`, { ...init, headers: { Cookie: `max_session=${token}`, Origin: "https://market.test", "Content-Type": "application/json" } }), marketEnv);
    const quote = await market("/api/offers/review",{method:"POST",body:JSON.stringify({releaseId:"book-release"})});
    const {reviewRef} = await quote.json() as {reviewRef:string};
    const accepted = await market("/api/orders",{method:"POST",body:JSON.stringify({releaseId:"book-release",reviewRef})});
    expect(accepted.status).toBe(201);
    const {id} = await accepted.json() as {id:string};
    expect((await market(`/api/orders/${id}/checkout`,{method:"POST",body:"{}"})).status).toBe(200);
    expect(await (await market(`/api/orders/${createdOrder}`)).json()).toMatchObject({ status: "pending" });
    expect(await (await market("/api/library")).json()).toEqual([]);
    paid = true;
    const receipt = await (await market(`/api/orders/${createdOrder}`)).json();
    expect(receipt).toMatchObject({ status: "paid" });
    expect(receipt).not.toHaveProperty("sessionId");
    expect(receipt).not.toHaveProperty("captureId");
    for (refunded of [0, 100, 100, 400, 1299, 1299]) {
      const full = refunded === 1299;
      expect(await (await market(`/api/orders/${createdOrder}`)).json()).toMatchObject({ status: full ? "refunded" : "paid" });
      expect(await (await market("/api/library")).json()).toHaveLength(full ? 0 : 1);
    }
  });
});
