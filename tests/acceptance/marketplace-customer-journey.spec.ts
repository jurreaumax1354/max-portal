import { SELF, applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it, vi } from "vitest";
import { sha256 } from "../../apps/worker/src/access";
import control from "../../apps/worker/src/marketplace-control";
import {readMarketplace} from "../../apps/worker/src/marketplace-domain";
import report from "../../apps/customer-payments/src/report";
import paymentWorker from "../../apps/customer-payments/src/index";
import identityWorker from "../../apps/customer-identity/src/index";
import marketplaceWorker from "../../apps/worker/src/marketplace-worker";
import type { Env } from "../../apps/worker/src/types";

const bindings = env as unknown as Env & { TEST_PAYMENT_MIGRATIONS: D1Migration[]; PAYMENT_TEST_DB:D1Database; TEST_MIGRATIONS: D1Migration[]; TEST_MARKET: D1Migration[]; OTHER_DB: D1Database };
const origin = "https://market.test";
const issuer = "https://identity.test";
const identityConfig = { OIDC_ISSUER: issuer, OIDC_CLIENT_ID: "synthetic-client", OIDC_CLIENT_SECRET: "synthetic-secret", MARKETPLACE_ORIGIN: origin };

beforeAll(async () => {
  await applyD1Migrations(bindings.PAYMENT_TEST_DB, bindings.TEST_PAYMENT_MIGRATIONS);
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await applyD1Migrations(bindings.OTHER_DB, bindings.TEST_MARKET);
  for (const db of [bindings.DB, bindings.OTHER_DB]) await db.batch([
    db === bindings.OTHER_DB
      ? db.prepare("INSERT INTO marketplace_factory_refs VALUES('product','MAX-GAMES','unit',?,'release','synthetic',1)").bind("a".repeat(64))
      :
    db.prepare("INSERT INTO products (id,name,stage) VALUES ('product','Synthetic product','Published')"),
    db.prepare("INSERT INTO marketplace_creators(id,slug,name,bio) VALUES ('creator','creator','Synthetic creator','Test')"),
    db.prepare("INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref) VALUES ('release','product','game','Synthetic game','Synthetic description','game','creator',1999,'USD','https://test.invalid/artifact',?, 'private-ref')").bind("a".repeat(64)),
    db.prepare("INSERT INTO marketplace_offers(id,release_id,qualification,starts_at,ends_at) VALUES('offer','release','eligible',0,?)").bind(Date.now()+600000),
  ]);
});

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

it.each([false, true, "square", "paypal", "braintree"] as const)("connects sign-in, purchase, entitlement, download, refund and logout using synthetic providers (independent: %s)", async independent => {
  const keyPair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const publicKey = { ...await crypto.subtle.exportKey("jwk", keyPair.publicKey), kid: "synthetic-key", alg: "RS256" };
  let state = "", orderId = "", paymentStatus = "pending";
  let subject = "synthetic-customer-"+independent;
  const grants = await Promise.all([subject, "synthetic-second"].map(async sub => ({
    customer: "customer:" + await sha256(sub), until: Date.now() + 600000,
    environment: "staging", project: "MAX-MARKETPLACE", revoked: false,
  })));
  let testers: string | undefined = JSON.stringify(grants);
  const prior=independent?await bindings.OTHER_DB.prepare("SELECT MAX(seq) FROM commerce_events").first<number>("MAX(seq)"):0;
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
    if(independent==="paypal" && url.startsWith("https://api-m.sandbox.paypal.com/v2/")){
      const amount={value:"19.99",currency_code:"USD"};
      if(url.endsWith("/capture")) return Response.json({id:"capture",amount,status:"COMPLETED",links:[{rel:"up",href:"https://api-m.sandbox.paypal.com/v2/payments/authorizations/auth"}]});
      const payments=url.endsWith("/authorize")?{authorizations:[{id:"auth",amount,status:"CREATED"}]}:
        paymentStatus==="pending"?{}:{captures:[{id:"capture",amount,status:paymentStatus==="refunded"?"REFUNDED":"COMPLETED"}]};
      return Response.json({id:"pp",status:url.endsWith("/orders")?"CREATED":"APPROVED",purchase_units:[{
        reference_id:orderId,custom_id:orderId,amount,payee:{merchant_id:"shop"},payments
      }],links:[{rel:"approve",href:"https://www.sandbox.paypal.com/checkoutnow?token=pp"}]});
    }
    if(independent==="square"&&url.startsWith("https://connect.squareupsandbox.com/v2/payments")){
      const money={amount:1999,currency:"USD"};
      const creating=url.endsWith("/payments");
      if(creating)expect(JSON.parse(String(init?.body))).toMatchObject({reference_id:orderId,amount_money:money});
      return Response.json({payment:{id:"sq",reference_id:orderId,amount_money:money,location_id:"shop",status:creating?"APPROVED":"COMPLETED",refunded_money:paymentStatus==="refunded"?money:null}});
    }
    if(independent && url.startsWith("https://api.stripe.com/v1/checkout/sessions")){
      if(init?.method==="POST"){
        const form=new URLSearchParams(String(init.body));
        orderId=form.get("client_reference_id")!;
        expect(form.get("line_items[0][price_data][unit_amount]")).toBe("1999");
      }
      const paid=paymentStatus!=="pending",refunded=paymentStatus==="refunded";
      return Response.json({id:"cs_test_58241",url:"https://checkout.stripe.com/test",livemode:false,
        client_reference_id:orderId,metadata:{orderId},amount_total:1999,currency:"usd",
        payment_status:paid?"paid":"unpaid",status:paid?"complete":"open",
        payment_intent:{livemode:false,status:"succeeded",latest_charge:{id:"ch_fixture",livemode:false,status:"succeeded",paid,captured:paid,amount:1999,currency:"usd",amount_captured:1999,amount_refunded:refunded?1999:0,refunded}}});
    }
    throw new Error(`Unexpected upstream request: ${url}`);
  });
  const identity = { fetch: (url: string, init: RequestInit) => identityWorker.fetch(new Request(url, init), identityConfig) } as unknown as Fetcher;
  const sdk={fetch:async(url:string,init:RequestInit)=>{
    const method=url.split("/").at(-1);
    const sale={id:"bt",orderId,amount:"19.99",currencyIsoCode:"USD",merchantAccountId:"shop",type:"sale",
      status:method==="sale"?"authorized":method==="submitForSettlement"?"submitted_for_settlement":"settled",
      refundIds:paymentStatus==="refunded"?["credit"]:[]};
    const value=method==="clientToken"?"synthetic":method==="find"?
      (JSON.parse(String(init.body))==="credit"?{...sale,id:"credit",type:"credit",refundedTransactionId:"bt"}:sale):
      {transaction:sale};
    return Response.json({environment:"sandbox",value});
  }} as unknown as Fetcher;
  const payments = { fetch: async (url: string, init?: RequestInit) => {
    if(independent)return paymentWorker.fetch(new Request(url,init),{DB:bindings.PAYMENT_TEST_DB,MARKETPLACE_ORIGIN:origin,STRIPE_SECRET_KEY:"sk_test_synthetic",...(typeof independent==="string"?{SANDBOX_PROVIDER:independent,BRAINTREE_SANDBOX:sdk,SANDBOX_ACCESS_TOKEN:"synthetic",SANDBOX_MERCHANT:"shop",SQUARE_APP_ID:"sandbox-id"}:{})});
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
  const market = (path: string, init: RequestInit = {}, configured = true) => {
    const headers = new Headers(init.headers);
    if (init.method === "POST") { headers.set("Origin", origin); if (init.body) headers.set("Content-Type","application/json"); }
    return marketplaceWorker.fetch(new Request(`${origin}${path}`, { ...init, headers }), { ...(independent ? { MARKETPLACE_DB: bindings.OTHER_DB, MARKETPLACE_DOMAIN: "staging", MARKETPLACE_STAGING_TESTERS: testers } : bindings), ALLOWED_ORIGINS: origin, MARKETPLACE_ORIGIN: origin, ENVIRONMENT: "staging", CUSTOMER_IDENTITY: identity, PAYMENTS: configured ? payments : undefined, DOWNLOADS: downloads } as Env);
  };
  vi.stubGlobal("fetch", upstream);
  try {
    expect((await (await market("/api/products")).json() as { items: unknown[] }).items).toHaveLength(1);
    const signIn = async (allowed = true) => {
      const start = await market("/api/auth/start", { method: "POST" });
      expect(start.status).toBe(200);
      const authorization = new URL((await start.json() as { url: string }).url);
      state = authorization.searchParams.get("state")!;
      expect(authorization.searchParams.get("nonce")).toBe(state);
      expect(authorization.searchParams.get("code_challenge_method")).toBe("S256");
      expect(authorization.searchParams.get("code_challenge")).toBe(encode(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state)))));
      const loginCookie = start.headers.get("Set-Cookie")!.match(/max_login=[a-f0-9]{64}/)![0];
      const complete = await market("/api/auth/complete", { method: "POST", headers: { Cookie: loginCookie }, body: JSON.stringify({ state, code: "synthetic-code" }) });
      if (!allowed) {
        expect(complete.status).toBe(403);
        expect(complete.headers.get("Set-Cookie")).toBeNull();
        return "";
      }
      expect(complete.status).toBe(200);
      return complete.headers.get("Set-Cookie")!.match(/max_session=[a-f0-9]{64}/)![0];
    };
    if (independent === true) {
      testers = undefined;
      await signIn(false);
      testers = JSON.stringify(grants);
    }
    const cookie = await signIn();
    const headers = { Cookie: cookie };
    expect(await (await market("/api/account", { headers })).json()).toMatchObject({ name: "Test Customer" });
    if (independent === true) {
      for (const invalid of [
        undefined, "invalid", JSON.stringify([grants[0], grants[0]]),
        ...[{ revoked: true }, { until: Date.now() - 1 }, { project: "other" },
          { environment: "production" }].map(change => JSON.stringify([{ ...grants[0], ...change }])),
      ]) {
        testers = invalid;
        expect((await market("/api/account", { headers })).status).toBe(401);
      }
      testers = JSON.stringify(grants);
    }
    // A customer purchase must not grant access to the staff BEEMAX console.
    expect((await SELF.fetch("https://portal.test/api/bemax/conversations", { headers })).status).toBe(401);
    expect((await SELF.fetch("https://portal.test/api/bemax/chat", { method: "POST", headers, body: JSON.stringify({ conversationId: "staff-conversation", message: "Hello" }) })).status).toBe(401);
    expect((await market("/api/bemax/chat", { method: "POST", headers, body: JSON.stringify({ conversationId: "staff-conversation", message: "Hello" }) })).status).toBe(404);
    const quote = await market("/api/offers/review",{method:"POST",headers,body:JSON.stringify({releaseId:"release"})});
    const {reviewRef} = await quote.json() as {reviewRef:string};
    const accepted = await market("/api/orders",{method:"POST",headers,body:JSON.stringify({releaseId:"release",reviewRef})});
    expect(accepted.status).toBe(201);
    const {id} = await accepted.json() as {id:string};
    if (independent) {
      expect((await market(`/api/orders/${id}/checkout`, {method:"POST",headers,body:"{}"}, false)).status).toBe(503);
      expect(orderId).toBe("");
    }
    if(typeof independent==="string")orderId=id;
    expect((await market(`/api/orders/${id}/checkout`,{method:"POST",headers,body:"{}"})).status).toBe(200);
    expect((await (await market(`/api/orders/${orderId}`, { headers })).json())).toMatchObject({ status: "pending" });
    expect(await (await market("/api/library", { headers })).json()).toEqual([]);
    if(typeof independent==="string"){
      const confirm=await market(`/api/orders/${id}/checkout`,{method:"POST",headers,body:JSON.stringify({step:"confirm",nonce:independent==="paypal"?undefined:"synthetic-token"})});
      expect(await confirm.json()).toMatchObject({submitted:true,status:"pending"});
    }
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
    if(independent){
      const key={MARKETPLACE_DOMAIN:"staging",ENVIRONMENT:"staging",MARKETPLACE_CONTROL_KEY:crypto.randomUUID(),MARKETPLACE_CONTROL_UNTIL:String(Date.now()+60000),MARKETPLACE_CONTROL_REVOKED:"false"};
      const receiver={...key,MARKETPLACE_DB:bindings.OTHER_DB,PAYMENT_REPORT:{fetch:(url:string)=>report.fetch(new Request(url),{ENVIRONMENT:"staging",DB:bindings.PAYMENT_TEST_DB})}};
      const sender={...key,MARKETPLACE_CONTROL:{fetch:(url:string,init:RequestInit)=>control.fetch(new Request(url,init),receiver as unknown as Env)}};
      const inspection=await readMarketplace(sender as unknown as Env,`reconciliation/${orderId}`);
      expect(await inspection.json()).toMatchObject({aligned:true,orderStatus:"refunded",finance:{settlement:"unverified"}});
      const rows=(await bindings.OTHER_DB.prepare("SELECT kind FROM commerce_events WHERE kind='product_published' OR seq>? ORDER BY seq").bind(prior??0).all()).results.map(r=>r.kind);
      expect(rows.slice(0,5)).toEqual(["product_published","order_created","payment_captured","entitlement_granted","delivery_granted"]);
      expect(rows.slice(5).sort()).toEqual(["access_revoked","refund_completed"]);
    }
    await market("/api/auth/logout", { method: "POST", headers });
    expect((await market("/api/account", { headers })).status).toBe(401);
  } finally { vi.unstubAllGlobals(); }
});
