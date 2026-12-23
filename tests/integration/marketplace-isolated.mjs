import assert from "node:assert/strict";
import test from "node:test";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { worker } from "../../scripts/marketplace-preview.mjs";
import { emptySchema, isolatedMarketplace } from "../../scripts/marketplace-isolated.mjs";

test("unseeded local Marketplace fails closed without Portal, identity or payment bindings", async t => {
  const mf = await isolatedMarketplace();
  t.after(() => mf.dispose());
  const origin = "http://127.0.0.1:4174";
  const call = (path, options) => mf.dispatchFetch(origin + "/api/" + path, options);
  assert.deepEqual((await (await call("products")).json()).items, []);
  const db = await mf.getD1Database("MARKETPLACE_DB", "market");
  assert.equal(await db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name IN ('staff_sessions','products','factory_runs','security_audit')").first("n"), 0);
  for (const [path, status] of Object.entries({
    account: 401, orders: 401, library: 401, downloads: 401, mii: 404, "sports/mission-control": 502,
  })) assert.equal((await call(path)).status, status, path);
  assert.equal((await call("auth/start", { method: "POST", headers: { origin } })).status, 503);
  assert.equal((await call("products", { headers: { origin: "https://portal.invalid" } })).status, 403);
});

// Only the test runner provisions a synthetic issuer. No payment service, external
// provider, identity shortcut or seeded catalogue is attached to the preview.
test("synthetic signed identities: review, free order, replay, entitlement, isolation and logout", async t => {
  const origin = "https://market.invalid";
  const issuer = "https://issuer.invalid";
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const identity = await build({ entryPoints: ["apps/customer-identity/src/index.ts"], bundle: true, write: false, format: "esm" });
  const grants = ["first", "second"].map(sub => ({
    customer: "customer:" + createHash("sha256").update(sub).digest("hex"),
    environment: "staging", project: "MAX-MARKETPLACE", revoked: false, until: Date.now() + 60000,
  }));
  const market = await worker("market", "marketplace-worker", "unused", {
    MARKETPLACE_DOMAIN: "staging", ENVIRONMENT: "staging", MARKETPLACE_ORIGIN: origin,
    MARKETPLACE_STAGING_TESTERS: JSON.stringify(grants),
  }, { CUSTOMER_IDENTITY: "identity" });
  market.d1Databases = { MARKETPLACE_DB: "test-only" };
  const mf = new Miniflare(convertV4MiniflareOptions({ cf: false, host: "127.0.0.1", port: 0, workers: [
    market, {
      name: "identity", script: identity.outputFiles[0].text, modules: true, compatibilityDate: "2026-04-01",
      bindings: { OIDC_ISSUER: issuer, OIDC_CLIENT_ID: "test", OIDC_CLIENT_SECRET: "fixture", MARKETPLACE_ORIGIN: origin },
      async outboundService(req) {
        if (req.url === issuer + "/.well-known/openid-configuration")
          return Response.json({ issuer, authorization_endpoint: issuer + "/login", token_endpoint: issuer + "/token", jwks_uri: issuer + "/keys" });
        if (req.url === issuer + "/keys") return Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "fixture", alg: "RS256" }] });
        if (req.url !== issuer + "/token") return new Response(null, { status: 403 });
        const form = new URLSearchParams(await req.text());
        const claims = { iss: issuer, aud: "test", sub: form.get("code"), name: "Synthetic user",
          nonce: form.get("code_verifier"), exp: Math.floor(Date.now()/1000) + 60 };
        const payload = encode({ alg: "RS256", kid: "fixture" }) + "." + encode(claims);
        return Response.json({ id_token: payload + "." + sign("RSA-SHA256", Buffer.from(payload), privateKey).toString("base64url") });
      },
    },
  ] }));
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("MARKETPLACE_DB", "market");
  await db.batch((await emptySchema("staging")).map(sql => db.prepare(sql)));
  await db.prepare("INSERT INTO marketplace_creators VALUES ('creator','creator','Test creator','Synthetic')").run();
  for (const [id, amount] of [["free", 0], ["paid", 123]]) {
    const digest = "a".repeat(64);
    await db.batch([
      db.prepare("INSERT INTO marketplace_factory_refs VALUES(?,'MAX-GAMES','unit',?,?,'synthetic',1)").bind(id,digest,id),
      db.prepare("INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref) VALUES (?,?,?,'Synthetic game','Test','game','creator',?,'USD','https://test.invalid/artifact',?,'private')").bind(id,id,id,amount,digest),
      db.prepare("INSERT INTO marketplace_offers VALUES(?,?,1,'blocked',0,?)").bind(id,id,Date.now()+60000),
    ]);
  }
  const call = (path, cookie = "", body) => mf.dispatchFetch(origin + "/api/" + path, {
    method: body ? "POST" : "GET", headers: { origin, cookie, "content-type": "application/json" }, body: JSON.stringify(body),
  });
  async function login(code, status = 200) {
    const start = await call("auth/start", "", {});
    assert.equal(start.status, 200);
    const state = new URL((await start.json()).url).searchParams.get("state");
    const response = await call("auth/complete", start.headers.get("set-cookie").split(";")[0], { code, state });
    assert.equal(response.status, status);
    if (response.ok) return response.headers.get("set-cookie").match(/max_session=[a-f0-9]{64}/)[0];
    assert.doesNotMatch(response.headers.get("set-cookie") ?? "", /max_session=/);
  }
  await login("unassigned", 403);
  const first = await login("first"), second = await login("second");
  assert.equal((await (await call("games?q=Synthetic")).json()).items.length, 2);
  for (const releaseId of ["paid", "free"]) {
    await db.prepare("UPDATE marketplace_offers SET qualification='eligible',revision=revision+1 WHERE id=?").bind(releaseId).run();
    const item = await (await call("products/" + releaseId)).json();
    assert.equal(item.id, releaseId);
    const review = await call("offers/review", first, { releaseId });
    assert.equal(review.status, 201);
    const { reviewRef, offer } = await review.json();
    assert.equal(offer.priceMinor, item.priceMinor);
    const body = { releaseId, reviewRef };
    assert.equal((await call("orders", second, body)).status, 404);
    const order = await call("orders", first, body);
    if (releaseId === "paid") {
      assert.equal(order.status, 503);
      await db.prepare("UPDATE marketplace_offers SET qualification='blocked',revision=revision+1 WHERE id=?").bind(releaseId).run();
      assert.deepEqual(await (await call("library", first)).json(), []);
      continue;
    }
    assert.equal(order.status, 201);
    const { id } = await order.json();
    assert.deepEqual(await (await call("orders", first, body)).json(), { id, status: "paid", replayed: true });
    assert.equal((await call("orders/" + id, second)).status, 404);
    assert.equal((await (await call("orders", first)).json()).length, 1);
    assert.deepEqual((await (await call("library", first)).json()).map(row => row.id), ["free"]);
    assert.deepEqual(await (await call("library", second)).json(), []);
    assert.equal((await call("downloads", second, { releaseId })).status, 403);
  }
  assert.equal(await db.prepare("SELECT COUNT(*) n FROM commerce_events WHERE kind='entitlement_granted'").first("n"), 1);
  assert.equal((await call("auth/logout", first, {})).status, 200);
  assert.equal((await call("account", first)).status, 401);
});

test("restricted pilot: one-time OIDC, pinned bytes, customer isolation, expiry and revocation", async t => {
  const { restrictedMarketplace, restrictedOrigin } = await import("../../scripts/marketplace-isolated.mjs");
  const { artifact, releaseId, digest } = await import("../../scripts/marketplace-restricted.mjs");
  const { mf, db, authorize } = await restrictedMarketplace();
  t.after(() => mf.dispose());
  const call = (path, cookie = "", body) => mf.dispatchFetch(restrictedOrigin + "/api/" + path, {
    method: body ? "POST" : "GET", headers: { origin: restrictedOrigin, cookie, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  async function login(subject, expected = 200) {
    const start = await call("auth/start", "", {});
    assert.equal(start.status, 200);
    const { url } = await start.json();
    const selection = await authorize(new Request(url, {
      method: "POST", headers: { origin: restrictedOrigin }, body: new URLSearchParams({ subject }),
    }));
    assert.equal(selection.status, 303);
    const back = new URL(selection.headers.get("location"));
    const body = Object.fromEntries(back.searchParams);
    const flowCookie = start.headers.getSetCookie()[0].split(";")[0];
    const complete = await call("auth/complete", flowCookie, body);
    assert.equal(complete.status, expected);
    assert.equal((await call("auth/complete", flowCookie, body)).status, 401);
    const session = complete.headers.getSetCookie().find(c => /^max_session=[a-f0-9]{64}/.test(c));
    assert.equal(Boolean(session), expected === 200);
    return session?.split(";")[0];
  }
  await login("unassigned", 403);
  const first = await login("first");
  const second = await login("second");
  assert.equal((await call("account", "max_session=" + "0".repeat(64))).status, 401);
  assert.equal((await call("downloads", "", { releaseId })).status, 401);
  const { items } = await (await call("products?q=Preview")).json();
  assert.deepEqual(items.map(i => i.id), [releaseId]);
  const { reviewRef, offer } = await (await call("offers/review", first, { releaseId })).json();
  assert.equal(offer.priceMinor, 0);
  assert.equal(offer.byteDigest, digest);
  const order = await call("orders", first, { releaseId, reviewRef });
  assert.equal(order.status, 201);
  const { id } = await order.json();
  assert.deepEqual(await (await call("orders", first, { releaseId, reviewRef })).json(), { id, status: "paid", replayed: true });
  assert.equal((await call("orders/" + id, second)).status, 404);
  assert.equal((await call("downloads", second, { releaseId })).status, 403);
  const { url } = await (await call("downloads", first, { releaseId })).json();
  const path = new URL(url).pathname.slice(5) + new URL(url).search;
  assert.equal((await call(path)).status, 401);
  assert.equal((await call(path, second)).status, 403);
  const download = await call(path, first);
  assert.equal(download.status, 200, await download.clone().text());
  assert.equal(download.headers.get("content-disposition"), "attachment");
  assert.equal(await download.text(), artifact);
  assert.equal(await db.prepare("SELECT COUNT(*) n FROM marketplace_retrieval_events WHERE stage='STORAGE_BYTES_VERIFIED' AND observed_digest=?").bind(digest).first("n"), 1);
  assert.equal(await db.prepare("SELECT COUNT(*) n FROM marketplace_retrieval_events WHERE stage='RESPONSE_PREPARED'").first("n"), 1);
  assert.equal((await mf.dispatchFetch(restrictedOrigin + "/__preview/test-kit")).status, 404);
  await db.prepare("INSERT INTO marketplace_revocations(version) VALUES('preview-v1')").run();
  assert.equal((await call(path, first)).status, 410);
  assert.equal((await call("downloads", first, { releaseId })).status, 410);
  await db.prepare("UPDATE customer_sessions SET expires_at=1 WHERE token_hash=?")
    .bind(createHash("sha256").update(first.split("=")[1]).digest("hex")).run();
  assert.equal((await call("account", first)).status, 401);
  assert.equal((await call("auth/logout", second, {})).status, 200);
  assert.equal((await call("account", second)).status, 401);
});
