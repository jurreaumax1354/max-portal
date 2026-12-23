import { SignJWT } from "jose";
import { localAccess, linkSchema } from "../../tools/beemax-wp003/hybrid";
import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { sha256 } from "../../apps/worker/src/access";
import { customer, randomToken } from "../../apps/worker/src/customer-auth";
import { activeEntitlement } from "../../apps/worker/src/marketplace-downloads";
import marketplace from "../../apps/worker/src/marketplace-worker";
import type { Env } from "../../apps/worker/src/types";
import { refundPosition } from "../../icvs/mmos/refunds";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const { DB } = bindings;
const origin = "https://market.test";
const reference = "test/release-v1.txt";
const contents = "MMOS synthetic local release v1\n";
// Independently pinned fixture approval, for local testing only.
const digest =
  "009900f88909ce4fe83344827511885b448a1e7ae3915f9b25436c71e1395155";
const secret = randomToken();
const owner = randomToken();
const other = randomToken();

beforeAll(async () => {
  await applyD1Migrations(DB, bindings.TEST_MIGRATIONS);
  await DB.batch([
    DB.prepare(
      "INSERT INTO products(id,name,stage) VALUES('p','Synthetic release','Published')",
    ),
    DB.prepare(
      "INSERT INTO marketplace_creators(id,slug,name) VALUES('c','test','Synthetic creator')",
    ),
    DB.prepare(
      `INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref)
      VALUES('r','p','test','Synthetic','Local test only','asset','c',1299,'USD','https://market.test/item',?,?)`,
    ).bind(digest, reference),
    DB.prepare(
      "INSERT INTO customer_accounts(id,identity_subject,name) VALUES('a','a','Test A'),('b','b','Test B')",
    ),
    DB.prepare("INSERT INTO customer_sessions VALUES(?,?,?),(?,?,?)").bind(
      await sha256(owner),
      "a",
      Date.now() + 3600000,
      await sha256(other),
      "b",
      Date.now() + 3600000,
    ),
    DB.prepare(
      "INSERT INTO marketplace_offers(id,release_id,qualification,starts_at,ends_at) VALUES('fulfillment-test-offer','r','eligible',0,?)",
    ).bind(Date.now() + 3600000),
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function fixture() {
  await DB.batch([
    DB.prepare("DELETE FROM marketplace_download_audits WHERE release_id='r'"),
    DB.prepare("DELETE FROM marketplace_downloads WHERE release_id='r'"),
    DB.prepare("DELETE FROM customer_library WHERE release_id='r'"),
    // Reset only the order created by this suite's synthetic reviewed flow.
    DB.prepare("DELETE FROM marketplace_orders WHERE customer_id='a' AND release_id='r' AND review_ref_hash IS NOT NULL"),
    DB.prepare(
      "UPDATE marketplace_releases SET download_ref=? WHERE id='r'",
    ).bind(reference),
  ]);
  const objects = new Map([[reference, contents]]);
  const links = new Map<string, number>();
  const receipts: { customerId: string; digest: string }[] = [];
  let refunded = 0;
  let unavailable = false;
  let orderId = "";
  const payments = {
    fetch: async (url: string, init?: RequestInit) => {
      if (url === "https://payments.internal/checkout" && init?.method === "POST") {
        expect(new Headers(init.headers).get("Idempotency-Key")).toBe(orderId);
        expect(JSON.parse(String(init.body))).toMatchObject({
          orderId, customerId: "a", amount: 1299, currency: "USD",
        });
        return Response.json({
          id: "test-payment",
          url: "https://checkout.stripe.com/synthetic-fulfillment",
          testMode: true,
        });
      }
      expect(url).toBe("https://payments.internal/payments/test-payment");
      return unavailable
        ? new Response(null, { status: 503 })
        : Response.json({
            orderId,
            amount: 1299,
            currency: "USD",
            status: refundPosition(1299, refunded).status,
            testMode: true,
          });
    },
  } as unknown as Fetcher;

  // Synthetic same-origin adapter; the trusted storage boundary owns the final
  // byte check. Production provider URLs are not contacted or simulated as live.
  const downloads = {
    fetch: async (_url: string, init: RequestInit) => {
      const grant = JSON.parse(String(init.body));
      if (
        grant.reference !== reference ||
        grant.releaseId !== "r" ||
        grant.customerId !== "a" ||
        !(grant.expiresIn > 0 && grant.expiresIn <= 300)
      )
        return new Response(null, { status: 400 });
      const url = origin + "/storage/" + crypto.randomUUID();
      links.set(url, Date.now() + grant.expiresIn * 1000);
      return Response.json({ url });
    },
  } as unknown as Fetcher;

  const request = (url: string, token: string) =>
    new Request(url, { headers: { Cookie: "max_session=" + token } });
  async function retrieve(url: string, token = owner) {
    const deadline = links.get(url);
    if (!deadline || Date.now() >= deadline)
      return new Response(null, { status: 410 });
    const user = await customer(request(url, token), bindings);
    if (
      user?.id !== "a" ||
      !(await activeEntitlement(
        { ...bindings, ENVIRONMENT: "staging", PAYMENTS: payments },
        user.id,
        "r",
      ))
    )
      return new Response(null, { status: 403 });
    const body = objects.get(reference);
    if (!body) return new Response(null, { status: 404 });
    if ((await sha256(body)) !== digest)
      return new Response(null, { status: 503 });
    receipts.push({ customerId: user.id, digest });
    return new Response(body);
  }

  const run = (req: Request) =>
    marketplace.fetch(req, {
      ...bindings,
      ENVIRONMENT: "staging",
      PAYMENTS: payments,
      DOWNLOADS: downloads,
      DOWNLOADS_SECRET: secret,
      MARKETPLACE_ORIGIN: origin,
      ALLOWED_ORIGINS: origin,
    });
  const post = (path: string, body: object) =>
    run(new Request(origin + path, {
      method: "POST",
      headers: { Origin: origin, Cookie: "max_session=" + owner, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }));
  const review = await post("/api/offers/review", { releaseId: "r" });
  expect(review.status).toBe(201);
  const { reviewRef } = await review.json() as { reviewRef: string };
  const acceptance = await post("/api/orders", { releaseId: "r", reviewRef });
  expect(acceptance.status).toBe(201);
  const accepted = await acceptance.json() as { id: string; status: string };
  expect(accepted.status).toBe("pending");
  orderId = accepted.id;
  const checkout = await post(`/api/orders/${orderId}/checkout`, {});
  expect(checkout.status).toBe(200);

  async function settle(total: number) {
    refunded = total;
    return (await run(request(`${origin}/api/orders/${orderId}`, owner))).json();
  }
  async function issue() {
    const res = await run(
      new Request(origin + "/api/downloads", {
        method: "POST",
        headers: { Origin: origin, Cookie: "max_session=" + owner },
        body: JSON.stringify({ releaseId: "r" }),
      }),
    );
    expect(res.status).toBe(200);
    return ((await res.json()) as { url: string }).url;
  }
  const resolve = (url: string, token = owner) => run(request(url, token));
  expect(await settle(0)).toMatchObject({ status: "paid" });
  const url = await issue();
  const redirect = await resolve(url);
  expect(redirect.status).toBe(302);
  const location = redirect.headers.get("Location")!;
  return {
    orderId,
    payments,
    url,
    location,
    resolve,
    retrieve,
    objects,
    receipts,
    settle,
    provider(total: number, offline = false) {
      refunded = total;
      unavailable = offline;
    },
  };
}

it("delivers the approved bytes repeatedly, recording distinct resolution and receipt evidence", async () => {
  const f = await fixture();
  for (let i = 0; i < 2; i++) {
    const response = await f.retrieve(f.location);
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new TextEncoder().encode(contents),
    );
    expect(f.receipts[i]).toEqual({ customerId: "a", digest });
  }
  const events = await DB.prepare(
    "SELECT event_type FROM marketplace_download_audits ORDER BY rowid",
  ).all();
  expect(events.results.map((row) => row.event_type)).toEqual([
    "GRANT_ISSUED",
    "RESOLVED_SUCCESS",
  ]);
  expect(
    await DB.prepare(
      "SELECT customer_id,release_id FROM marketplace_downloads",
    ).first(),
  ).toEqual({ customer_id: "a", release_id: "r" });
});

it("requires the owning customer at resolution and retrieval", async () => {
  const f = await fixture();
  for (const token of ["", other]) {
    expect((await f.resolve(f.url, token)).status).toBe(403);
    expect((await f.retrieve(f.location, token)).status).toBe(403);
  }
  expect(f.receipts).toHaveLength(0);
});

it("expires the provider URL and signed grant independently", async () => {
  const f = await fixture();
  const now = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(now + 300000);
  expect((await f.retrieve(f.location)).status).toBe(410);
  clock.mockReturnValue(now + 900000);
  expect((await f.resolve(f.url)).status).toBe(410);
  expect(
    await DB.prepare(
      "SELECT event_type FROM marketplace_download_audits WHERE event_type='EXPIRED'",
    ).first(),
  ).toBeTruthy();
});

it("retains delivery after partial refunds but revokes outstanding links on a full refund", async () => {
  const f = await fixture();
  for (const amount of [100, 1298]) {
    expect(await f.settle(amount)).toMatchObject({ status: "paid" });
    expect(await (await f.retrieve(f.location)).text()).toBe(contents);
  }
  expect(await f.settle(1299)).toMatchObject({ status: "refunded" });
  expect((await f.resolve(f.url)).status).toBe(403);
  expect((await f.retrieve(f.location)).status).toBe(403);
});

it("rejects revoked library access even for outstanding grants", async () => {
  const f = await fixture();
  await DB.prepare("DELETE FROM customer_library WHERE customer_id='a'").run();
  expect((await f.resolve(f.url)).status).toBe(403);
  expect((await f.retrieve(f.location)).status).toBe(403);
});

it("withholds incorrect or unavailable content and recovers after repair", async () => {
  const f = await fixture();
  await DB.prepare(
    "UPDATE marketplace_releases SET download_ref='other' WHERE id='r'",
  ).run();
  expect((await f.resolve(f.url)).status).toBe(503);
  await DB.prepare(
    "UPDATE marketplace_releases SET download_ref=? WHERE id='r'",
  )
    .bind(reference)
    .run();
  f.objects.delete(reference);
  expect((await f.retrieve(f.location)).status).toBe(404);
  f.objects.set(reference, contents + "corrupt");
  expect((await f.retrieve(f.location)).status).toBe(503);
  expect(f.receipts).toHaveLength(0);
  f.objects.set(reference, contents);
  expect(await (await f.retrieve(f.location)).text()).toBe(contents);
});

it("checks refunds without a customer order refresh and holds delivery during provider failure", async () => {
  const f = await fixture();
  f.provider(100, true);
  expect((await f.resolve(f.url)).status).toBe(503);
  f.provider(100);
  expect((await f.resolve(f.url)).status).toBe(302);
  f.provider(1299);
  expect((await f.resolve(f.url)).status).toBe(403);
  expect((await f.retrieve(f.location)).status).toBe(403);
  expect(
    await DB.prepare(
      "SELECT status FROM marketplace_orders WHERE id=?",
    ).bind(f.orderId).first(),
  ).toEqual({ status: "refunded" });
});

it("shares one commercial decision across direct and consented synthetic access until revocation",async()=>{
  const f=await fixture();
  await DB.prepare(linkSchema).run();
  const key=crypto.getRandomValues(new Uint8Array(32));
  const access=localAccess({...bindings,ENV:"wp006-local",ENVIRONMENT:"staging",PAYMENTS:f.payments},key);
  const direct=new Request(origin,{headers:{cookie:"max_session="+owner}});
  const stranger=new Request(origin,{headers:{cookie:"max_session="+other}});
  const sign=(scope:string,grant:string,exp="3m")=>new SignJWT({scope,grant,account:"a"})
    .setProtectedHeader({alg:"HS256"}).setIssuedAt().setExpirationTime(exp)
    .setSubject("synthetic-principal").setIssuer("https://synthetic-connector.invalid")
    .setAudience("urn:max:wp006:local").sign(key);
  const consent=await sign("link","one");
  const linked=await sign("entitlements:read","one");
  expect(await access.link(stranger,consent,true)).toBe(false);
  expect(await access.link(direct,consent,false)).toBe(false);
  expect(await access.entitled({linked},"r")).toBe(false);
  expect(await access.link(direct,consent,true)).toBe(true);
  expect(await access.entitled({direct},"r")).toBe(true);
  expect(await access.entitled({linked},"r")).toBe(true);
  await expect(access.entitled({linked:consent},"r")).rejects.toThrow();
  await expect(access.entitled({linked:await sign("entitlements:read","one","-1m")},"r")).rejects.toThrow();
  expect(await access.unlink(stranger,"one")).toBe(false);
  expect(await access.unlink(direct,"one")).toBe(true);
  expect(await access.link(direct,consent,true)).toBe(false);
  expect(await access.entitled({direct},"r")).toBe(true);
  expect(await access.link(direct,await sign("link","two"),true)).toBe(true);
  expect(await access.entitled({linked},"r")).toBe(false);
  const next=await sign("entitlements:read","two");
  expect(await access.entitled({linked:next},"r")).toBe(true);
  await f.settle(1299);
  expect(await access.entitled({linked:next},"r")).toBe(false);
  expect(await access.entitled({direct},"r")).toBe(false);
});
