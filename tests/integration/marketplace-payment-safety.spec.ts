import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import marketplaceWorker from "../../apps/worker/src/marketplace-worker";
import { randomToken } from "../../apps/worker/src/customer-auth";
import { sha256 } from "../../apps/worker/src/access";
import type { Env } from "../../apps/worker/src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const origin = "https://market.test";
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });

async function fixture() {
  const id = crypto.randomUUID(), userId = crypto.randomUUID(), token = randomToken();
  await bindings.DB.batch([
    bindings.DB.prepare("INSERT INTO products(id,name,stage) VALUES(?,?,'Published')").bind(`p-${id}`, "Synthetic product"),
    bindings.DB.prepare("INSERT INTO marketplace_creators(id,slug,name) VALUES(?,?,?)").bind(`c-${id}`, `creator-${id}`, "Synthetic creator"),
    bindings.DB.prepare("INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref) VALUES(?,?,?,?,?,'game',?,1999,'USD',?,?,?)")
      .bind(`r-${id}`, `p-${id}`, `release-${id}`, "Synthetic product", "Test", `c-${id}`, "https://example.invalid/item", "a".repeat(64), "test"),
    bindings.DB.prepare("UPDATE marketplace_offers SET qualification='blocked',revision=revision+1 WHERE qualification='eligible'"),
    bindings.DB.prepare("INSERT INTO marketplace_offers(id,release_id,qualification,starts_at,ends_at) VALUES(?,?,'eligible',0,?)")
      .bind(id,`r-${id}`,Date.now()+600000),
    bindings.DB.prepare("INSERT INTO customer_accounts(id,identity_subject,name) VALUES(?,?,?)").bind(userId, userId, "Synthetic customer"),
    bindings.DB.prepare("INSERT INTO customer_sessions(token_hash,customer_id,expires_at) VALUES(?,?,?)").bind(await sha256(token), userId, Date.now() + 60_000),
  ]);
  return { userId, releaseId: `r-${id}`, cookie: `max_session=${token}` };
}

it("deduplicates orders and grants one entitlement only after matching synthetic settlement", async () => {
  const customer = await fixture(), keys: string[] = [];
  let orderId = "", status = "pending";
  const payments = { fetch: async (url: string, init?: RequestInit) => {
    if (url.endsWith("/checkout")) {
      const body = JSON.parse(String(init?.body)); orderId = body.orderId;
      keys.push(new Headers(init?.headers).get("Idempotency-Key")!);
      return Response.json({ id: `provider-${orderId}`, url: "https://checkout.stripe.com/test", testMode: true });
    }
    return Response.json({ orderId, amount: 1999, currency: "USD", status });
  } } as unknown as Fetcher;
  const market = (path: string, method = "GET", body?: unknown) => marketplaceWorker.fetch(new Request(`${origin}${path}`, {
    method, headers: { Origin: origin, Cookie: customer.cookie, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}),
  }), { ...bindings, ALLOWED_ORIGINS: origin, MARKETPLACE_ORIGIN: origin, PAYMENTS: payments, ENVIRONMENT: "staging" });
  const quote = await market("/api/offers/review", "POST", { releaseId: customer.releaseId });
  expect(quote.status).toBe(201);
  const { reviewRef } = await quote.json() as {reviewRef:string};
  const body = { releaseId: customer.releaseId, reviewRef };
  const [first, second] = await Promise.all([market("/api/orders", "POST", body), market("/api/orders", "POST", body)]);
  expect([first.status, second.status].sort()).toEqual([200, 201]);
  const a = await first.json() as { id: string }, b = await second.json() as { id: string };
  expect(a.id).toBe(b.id);
  expect(keys).toEqual([]);
  expect((await market(`/api/orders/${a.id}/checkout`, "POST", {})).status).toBe(200);
  expect(new Set(keys)).toEqual(new Set([a.id]));
  expect((await (await market(`/api/orders/${a.id}`)).json())).toMatchObject({ status: "pending" });
  expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM customer_library WHERE customer_id=?").bind(customer.userId).first()).toEqual({ n: 0 });
  status = "paid";
  const settled = await Promise.all([market(`/api/orders/${a.id}`), market(`/api/orders/${a.id}`)]);
  expect(await Promise.all(settled.map((response) => response.json()))).toEqual([{ id: a.id, status: "paid" }, { id: a.id, status: "paid" }]);
  expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM marketplace_orders WHERE customer_id=?").bind(customer.userId).first()).toEqual({ n: 1 });
  expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM customer_library WHERE customer_id=?").bind(customer.userId).first()).toEqual({ n: 1 });
});

it("rejects mismatched evidence and never grants a failed payment", async () => {
  const customer = await fixture(); let orderId = "", amount = 1, status = "paid", sessionId: string | undefined;
  const payments = { fetch: async (url: string, init?: RequestInit) => {
    if (url.endsWith("/checkout")) { orderId = JSON.parse(String(init?.body)).orderId; return Response.json({ id: `provider-${orderId}`, url: "https://checkout.stripe.com/test", testMode: true }); }
    return Response.json({ orderId, amount, currency: "USD", status, sessionId });
  } } as unknown as Fetcher;
  const market = (path: string, method = "GET", body?: unknown) => marketplaceWorker.fetch(new Request(`${origin}${path}`, {
    method, headers: { Origin: origin, Cookie: customer.cookie, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}),
  }), { ...bindings, ALLOWED_ORIGINS: origin, MARKETPLACE_ORIGIN: origin, PAYMENTS: payments, ENVIRONMENT: "staging" });
  const quote = await market("/api/offers/review", "POST", {releaseId:customer.releaseId});
  const {reviewRef} = await quote.json() as {reviewRef:string};
  const created = await market("/api/orders", "POST", { releaseId: customer.releaseId, reviewRef });
  const { id } = await created.json() as { id: string };
  expect((await market(`/api/orders/${id}/checkout`, "POST", {})).status).toBe(200);
  expect((await market(`/api/orders/${id}`)).status).toBe(503);
  expect(await bindings.DB.prepare("SELECT status FROM marketplace_orders WHERE id=?").bind(id).first()).toEqual({ status: "pending" });
  amount = 1999;
  sessionId = "synthetic-unrelated-session";
  expect((await market(`/api/orders/${id}`)).status).toBe(503);
  expect(await (await market("/api/library")).json()).toEqual([]);
  sessionId = `provider-${id}`;
  status = "failed";
  expect(await (await market(`/api/orders/${id}`)).json()).toMatchObject({ status: "failed" });
  expect(await bindings.DB.prepare("SELECT COUNT(*) AS n FROM customer_library WHERE customer_id=?").bind(customer.userId).first()).toEqual({ n: 0 });
});
