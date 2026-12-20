import { SELF, applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it, vi } from "vitest";
import identityWorker from "../../apps/customer-identity/src/index";
import marketplaceWorker from "../../apps/worker/src/marketplace-worker";
import type { Env } from "../../apps/worker/src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const origin = "https://market.test";
const issuer = "https://identity.test";
const identityConfig = { OIDC_ISSUER: issuer, OIDC_CLIENT_ID: "synthetic-client", OIDC_CLIENT_SECRET: "synthetic-secret", MARKETPLACE_ORIGIN: origin };

beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await bindings.DB.batch([
    bindings.DB.prepare("INSERT INTO products (id,name,stage) VALUES ('product','Synthetic product','Published')"),
    bindings.DB.prepare("INSERT INTO marketplace_creators(id,slug,name,bio) VALUES ('creator','creator','Synthetic creator','Test')"),
    bindings.DB.prepare("INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref) VALUES ('release','product','game','Synthetic game','Synthetic description','game','creator',1999,'USD','https://test.invalid/artifact',?, 'private-ref')").bind("a".repeat(64)),
    bindings.DB.prepare("INSERT INTO marketplace_offers(id,release_id,qualification,starts_at,ends_at) VALUES('offer','release','eligible',0,?)").bind(Date.now()+600000),
  ]);
});

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

it("connects sign-in, purchase, entitlement, download, refund and logout using synthetic providers", async () => {
  const keyPair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const publicKey = { ...await crypto.subtle.exportKey("jwk", keyPair.publicKey), kid: "synthetic-key", alg: "RS256" };
  let state = "", orderId = "", paymentStatus = "pending";
  let subject = "synthetic-customer";
  const upstream = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === `${issuer}/.well-known/openid-configuration`) return Response.json({ issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`, jwks_uri: `${issuer}/keys` });
    if (url === `${issuer}/keys`) return Response.json({ keys: [publicKey] });
    if (url === `${issuer}/token`) {
      const form = new URLSearchParams(String(init?.body));
      expect(form.get("code_verifier")).toBe(state);
      expect(form.get("code")).toBe("synthetic-code");
      const header = encode(new TextEncoder().encode(JSON.stringify({ alg: "RS256", kid: "synthetic-key" })));
      const claims = encode(new TextEncoder().encode(JSON.stringify({ iss: issuer, aud: identityConfig.OIDC_CLIENT_ID, exp: Math.floor(Date.now() / 1000) + 60, nonce: state, sub: subject, name: "Test Customer" })));
      const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keyPair.privateKey, new TextEncoder().encode(`${header}.${claims}`));
      return Response.json({ id_token: `${header}.${claims}.${encode(new Uint8Array(signature))}` });
    }
    throw new Error(`Unexpected upstream request: ${url}`);
  });
  const identity = { fetch: (url: string, init: RequestInit) => identityWorker.fetch(new Request(url, init), identityConfig) } as unknown as Fetcher;
  const payments = { fetch: async (url: string, init?: RequestInit) => {
    if (url.endsWith("/checkout")) {
      const input = JSON.parse(init!.body as string);
      expect(input).toMatchObject({ amount: 1999, currency: "USD" });
      orderId = input.orderId;
      return Response.json({ id: "synthetic-provider-order", url: "https://checkout.stripe.com/test", testMode: true });
    }
    return Response.json({ orderId, amount: 1999, currency: "USD", status: paymentStatus });
  } } as unknown as Fetcher;
  const downloads = { fetch: async (_url: string, init: RequestInit) => {
    expect(JSON.parse(init.body as string)).toMatchObject({ reference: "private-ref", expiresIn: 300 });
    return Response.json({ url: "https://downloads.test/synthetic-grant" });
  } } as unknown as Fetcher;
  const market = (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (init.method === "POST") { headers.set("Origin", origin); if (init.body) headers.set("Content-Type","application/json"); }
    return marketplaceWorker.fetch(new Request(`${origin}${path}`, { ...init, headers }), { ...bindings, ALLOWED_ORIGINS: origin, MARKETPLACE_ORIGIN: origin, ENVIRONMENT: "staging", CUSTOMER_IDENTITY: identity, PAYMENTS: payments, DOWNLOADS: downloads });
  };
  vi.stubGlobal("fetch", upstream);
  try {
    expect((await (await market("/api/products")).json() as { items: unknown[] }).items).toHaveLength(1);
    const signIn = async () => {
      const start = await market("/api/auth/start", { method: "POST" });
      expect(start.status).toBe(200);
      const authorization = new URL((await start.json() as { url: string }).url);
      state = authorization.searchParams.get("state")!;
      expect(authorization.searchParams.get("nonce")).toBe(state);
      expect(authorization.searchParams.get("code_challenge_method")).toBe("S256");
      expect(authorization.searchParams.get("code_challenge")).toBe(encode(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state)))));
      const loginCookie = start.headers.get("Set-Cookie")!.match(/max_login=[a-f0-9]{64}/)![0];
      const complete = await market("/api/auth/complete", { method: "POST", headers: { Cookie: loginCookie }, body: JSON.stringify({ state, code: "synthetic-code" }) });
      expect(complete.status).toBe(200);
      return complete.headers.get("Set-Cookie")!.match(/max_session=[a-f0-9]{64}/)![0];
    };
    const cookie = await signIn();
    const headers = { Cookie: cookie };
    expect(await (await market("/api/account", { headers })).json()).toMatchObject({ name: "Test Customer" });
    // A customer purchase must not grant access to the staff BEEMAX console.
    expect((await SELF.fetch("https://portal.test/api/bemax/conversations", { headers })).status).toBe(401);
    expect((await SELF.fetch("https://portal.test/api/bemax/chat", { method: "POST", headers, body: JSON.stringify({ conversationId: "staff-conversation", message: "Hello" }) })).status).toBe(401);
    expect((await market("/api/bemax/chat", { method: "POST", headers, body: JSON.stringify({ conversationId: "staff-conversation", message: "Hello" }) })).status).toBe(404);
    const quote = await market("/api/offers/review",{method:"POST",headers,body:JSON.stringify({releaseId:"release"})});
    const {reviewRef} = await quote.json() as {reviewRef:string};
    const accepted = await market("/api/orders",{method:"POST",headers,body:JSON.stringify({releaseId:"release",reviewRef})});
    expect(accepted.status).toBe(201);
    const {id} = await accepted.json() as {id:string};
    expect((await market(`/api/orders/${id}/checkout`,{method:"POST",headers,body:"{}"})).status).toBe(200);
    expect((await (await market(`/api/orders/${orderId}`, { headers })).json())).toMatchObject({ status: "pending" });
    expect(await (await market("/api/library", { headers })).json()).toEqual([]);
    paymentStatus = "paid";
    expect(await (await market(`/api/orders/${orderId}`, { headers })).json()).toMatchObject({ status: "paid" });
    expect(await (await market("/api/library", { headers })).json()).toHaveLength(1);
    expect(await (await market("/api/downloads", { method: "POST", headers, body: JSON.stringify({ releaseId: "release" }) })).json()).toEqual({ url: "https://downloads.test/synthetic-grant" });
    // While the first customer has access, a different signed-in customer has none.
    subject = "synthetic-second";
    const other = { Cookie: await signIn() };
    expect((await market("/api/account", { headers: other })).status).toBe(200);
    expect(await (await market("/api/orders", { headers: other })).json()).toEqual([]);
    expect((await market(`/api/orders/${orderId}`, { headers: other })).status).toBe(404);
    expect(await (await market("/api/library", { headers: other })).json()).toEqual([]);
    expect((await market("/api/downloads", { method: "POST", headers: other, body: JSON.stringify({ releaseId: "release" }) })).status).toBe(403);
    expect(await (await market("/api/library", { headers })).json()).toHaveLength(1);
    paymentStatus = "refunded";
    expect(await (await market(`/api/orders/${orderId}`, { headers })).json()).toMatchObject({ status: "refunded" });
    expect((await market("/api/downloads", { method: "POST", headers, body: JSON.stringify({ releaseId: "release" }) })).status).toBe(403);
    expect(await (await market("/api/library", { headers })).json()).toEqual([]);
    await market("/api/auth/logout", { method: "POST", headers });
    expect((await market("/api/account", { headers })).status).toBe(401);
  } finally { vi.unstubAllGlobals(); }
});
