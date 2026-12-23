import report from "../../scripts/marketplace-evidence.sql?raw";
import { applyD1Migrations, createExecutionContext, env } from "cloudflare:test";
import { beforeAll, expect, it, vi } from "vitest";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import worker from "../../apps/worker/src/marketplace-worker";
import { sha256 } from "../../apps/worker/src/access";
import { randomToken } from "../../apps/worker/src/customer-auth";
import type { Env } from "../../apps/worker/src/types";
import rollback from "../../apps/worker/d1/rollbacks/0058_marketplace_reviewed_offers.down.sql?raw";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[]; OTHER_DB:D1Database };
const db = bindings.DB;
const origin = "https://market.test";
beforeAll(async () => { await applyD1Migrations(db, bindings.TEST_MIGRATIONS); });
async function fixture(amount = 1299, qualification = "eligible") {
  const release = crypto.randomUUID(), creator = "creator-" + release;
  const token = randomToken(), other = randomToken(), hash = await sha256(token);
  const buyer=crypto.randomUUID(), stranger=crypto.randomUUID();
  await db.batch([
    db.prepare("UPDATE marketplace_offers SET qualification='blocked',revision=revision+1 WHERE qualification='eligible'"),
    db.prepare("INSERT INTO products(id,name,stage) VALUES(?,?,'Published')").bind(release,"Book"),
    db.prepare("INSERT INTO marketplace_creators(id,slug,name) VALUES(?,?,?)").bind(creator,creator,"Writer"),
    db.prepare(`INSERT INTO marketplace_releases(id,product_id,slug,title,summary,type,creator_id,price_minor,currency,artifact,digest,download_ref)
      VALUES(?,?,?,'Book','Synthetic book','media',?,?,'USD','artifact','digest','ref')`).bind(release,release,release,creator,amount),
    db.prepare("INSERT INTO marketplace_offers(id,release_id,qualification,starts_at,ends_at) VALUES(?,?,?,0,?)").bind(release,release,qualification,Date.now()+600000),
    db.prepare("INSERT INTO customer_accounts(id,identity_subject,name) VALUES(?,?,'Customer'),(?,?,'Other')").bind(buyer,buyer,stranger,stranger),
    db.prepare("INSERT INTO customer_sessions VALUES(?,?,?),(?,?,?)").bind(hash,buyer,Date.now()+600000,await sha256(other),stranger,Date.now()+600000),
  ]);
  const provider = vi.fn(async (_url:string, init?:RequestInit) => {
    if (!_url.endsWith("/checkout")) return Response.json({error:"No fixture for unrelated order"},{status:404});
    const payload = JSON.parse(String(init?.body));
    expect(await db.prepare("SELECT accepted_terms FROM marketplace_orders WHERE id=?").bind(payload.orderId).first("accepted_terms"))
      .toEqual(expect.any(String));
    expect(payload).toMatchObject({ amount, currency:"USD", title:"Book", customerId:buyer });
    expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(payload.orderId);
    return Response.json({id:"fake-"+release,url:"https://checkout.stripe.com/test",testMode:true});
  });
  const config = { ...bindings, ENVIRONMENT:"staging", MARKETPLACE_ORIGIN:origin, ALLOWED_ORIGINS:origin, PAYMENTS:{fetch:provider} as unknown as Fetcher };
  function call(path:string, body?:unknown, session=token, from=origin) {
    return worker.fetch(new Request(origin+path,{method:body===undefined?"GET":"POST",
      headers:{"Content-Type":"application/json",Origin:from,Cookie:`max_session=${session}`,Authorization:"Bearer synthetic-test-token"},
      ...(body===undefined?{}:{body:JSON.stringify(body)})}),config);
  }
  const review = () => call("/api/offers/review",{releaseId:release});
  async function quote() {
    const res = await review();
    expect(res.status).toBe(201);
    return (await res.json() as {reviewRef:string}).reviewRef;
  }
  const accept = (reviewRef:string) => call("/api/orders",{releaseId:release,reviewRef});
  return {release,creator,token,other,buyer,stranger,config,provider,call,review,quote,accept};
}

it("commits exact terms once and starts checkout only after persistence",async () => {
  const f = await fixture();
  const ref = await f.quote();
  const responses = await Promise.all([f.accept(ref),f.accept(ref)]);
  expect(responses.map(r=>r.status).sort()).toEqual([200,201]);
  const [a,b] = await Promise.all(responses.map(r=>r.json() as Promise<{id:string}>));
  expect(a.id).toBe(b.id);
  expect(f.provider).not.toHaveBeenCalled();
  const saved = await db.prepare("SELECT * FROM marketplace_orders WHERE id=?").bind(a.id).first<{accepted_terms:string;price_minor:number;currency:string}>();
  expect(saved).toMatchObject({price_minor:1299,currency:"USD"});
  expect(JSON.parse(saved!.accepted_terms)).toMatchObject({releaseId:f.release,offerId:f.release,creatorId:f.creator,priceMinor:1299,currency:"USD",revision:1});
  expect((await f.accept(await f.quote())).status).toBe(409);
  expect(f.provider).not.toHaveBeenCalled();
  expect((await f.call(`/api/orders/${a.id}/checkout`,{})).status).toBe(200);
  expect(f.provider).toHaveBeenCalledTimes(1);
  expect((await f.call("/api/orders")).status).toBe(200);
  expect(f.provider).toHaveBeenCalledTimes(1);
  await db.prepare("UPDATE marketplace_releases SET withdrawn_at=CURRENT_TIMESTAMP WHERE id=?").bind(f.release).run();
  expect((await f.accept(ref)).status).toBe(200);
  expect((await f.call(`/api/orders/${a.id}/checkout`,{})).status).toBe(409);
  expect(f.provider).toHaveBeenCalledTimes(1);
});

it("rejects foreign, staff-only, cross-release, expired, stale and client-priced requests", async () => {
  const f = await fixture();
  const ref = await f.quote(), path="/api/orders";
  expect((await f.call(path,{releaseId:f.release})).status).toBe(400);
  expect((await f.call(path,{releaseId:f.release,reviewRef:ref,priceMinor:1})).status).toBe(400);
  expect((await f.call(path,{releaseId:f.release,reviewRef:ref},f.other)).status).toBe(404);
  expect((await f.call(path,{releaseId:"different",reviewRef:ref})).status).toBe(409);
  for (const route of [path,"/api/offers/review",`/api/orders/${crypto.randomUUID()}/checkout`]) {
    expect((await f.call(route,{},"")).status).toBe(401);
    expect((await f.call(route,{},f.token,"https://foreign.test")).status).toBe(403);
  }
  await db.prepare("UPDATE marketplace_offer_reviews SET expires_at=0 WHERE ref_hash=?").bind(await sha256(ref)).run();
  expect((await f.accept(ref)).status).toBe(410);
  for (const change of [
    ["UPDATE marketplace_releases SET price_minor=1999 WHERE id=?",f.release],
    ["UPDATE marketplace_creators SET name='Renamed' WHERE id=?",f.creator],
    ["UPDATE marketplace_releases SET currency='EUR' WHERE id=?",f.release],
  ]) {
    const current = await f.quote();
    await db.prepare(change[0]).bind(change[1]).run();
    expect((await f.accept(current)).status).toBe(409);
  }
  expect(f.provider).not.toHaveBeenCalled();
  expect(await db.prepare("SELECT COUNT(*) AS n FROM marketplace_orders WHERE release_id=?").bind(f.release).first("n")).toBe(0);
});

it("denies preview and withdrawn releases, including change and revert",async () => {
  const f=await fixture(0,"preview_only");
  expect((await f.review()).status).toBe(404);
  await db.prepare("UPDATE marketplace_offers SET qualification='eligible',revision=revision+1 WHERE id=?").bind(f.release).run();
  const ref=await f.quote();
  await db.prepare("UPDATE marketplace_releases SET withdrawn_at=CURRENT_TIMESTAMP WHERE id=?").bind(f.release).run();
  expect((await f.accept(ref)).status).toBe(409);
  expect((await f.review()).status).toBe(404);
  await db.prepare("UPDATE marketplace_releases SET withdrawn_at=NULL WHERE id=?").bind(f.release).run();
  expect((await f.accept(ref)).status).toBe(409);
  expect((await f.accept(await f.quote())).status).toBe(201);
  expect((await (await f.call("/api/library")).json() as unknown[])).toHaveLength(1);
  expect(f.provider).not.toHaveBeenCalled();
});

it("rolls back the free order when entitlement insert fails and retries the same review",async () => {
  const f=await fixture(0), ref=await f.quote();
  await db.prepare("CREATE TRIGGER synthetic_deny_grant BEFORE INSERT ON customer_library BEGIN SELECT RAISE(ABORT,'fixture failure'); END").run();
  try {
    expect((await f.accept(ref)).status).toBe(503);
    expect(await db.prepare("SELECT id FROM marketplace_orders WHERE release_id=?").bind(f.release).first()).toBeNull();
  } finally { await db.prepare("DROP TRIGGER synthetic_deny_grant").run(); }
  expect((await f.accept(ref)).status).toBe(201);
  expect((await (await f.call("/api/library")).json() as unknown[])).toHaveLength(1);
});

it("preserves a legacy pending record across review, history, polling and scheduled reconciliation",async () => {
  const f=await fixture(), id="10000000-0000-4000-8000-000000000001", missing="10000000-0000-4000-8000-000000000002";
  await db.prepare(`INSERT INTO marketplace_orders(id,customer_id,release_id,price_minor,currency,status,provider_ref,created_at)
     VALUES(?,?,?,500,'EUR','pending','legacy-fixture','2020-01-01 00:00:00')`).bind(id,f.buyer,f.release).run();
  await db.prepare("INSERT INTO marketplace_orders(id,customer_id,release_id,price_minor,currency,status,created_at) VALUES(?,?,?,500,'EUR','pending','2020-01-02 00:00:00')").bind(missing,f.stranger,f.release).run();
  const incomplete = await db.prepare("SELECT * FROM marketplace_orders WHERE id=?").bind(missing).first();
  const original = await db.prepare("SELECT * FROM marketplace_orders WHERE id=?").bind(id).first();
  expect((await f.call("/api/orders")).status).toBe(200);
  expect(await (await f.call(`/api/orders/${id}`)).json()).toEqual({id,status:"pending"});
  expect(await (await f.accept(await f.quote())).json()).toMatchObject({code:"LEGACY_ORDER_REVIEW_REQUIRED",orderId:id});
  expect((await f.call(`/api/orders/${id}/checkout`,{})).status).toBe(409);
  expect(f.provider).not.toHaveBeenCalled();
  const ctx = createExecutionContext();
  await worker.scheduled({} as ScheduledController, f.config, ctx);
  await (await import("cloudflare:test")).waitOnExecutionContext(ctx);
  expect(f.provider.mock.calls.some(([url]) => url.endsWith("/legacy-fixture") || url.endsWith("/checkout"))).toBe(false);
  expect(await db.prepare("SELECT * FROM marketplace_orders WHERE id=?").bind(id).first()).toEqual(original);
  expect(await db.prepare("SELECT * FROM marketplace_orders WHERE id=?").bind(missing).first()).toEqual(incomplete);
});

it("permits an empty local rollback and refuses rollback when pilot evidence exists", async () => {
  const other=bindings.OTHER_DB;
  await applyD1Migrations(other,bindings.TEST_MIGRATIONS);
  const statements = rollback.replace(/^--.*$/gm,"").split(";").map(s=>s.trim()).filter(Boolean);
  const down = (database:D1Database) => database.batch(statements.map(sql=>database.prepare(sql)));
  await down(other);
  expect(await other.prepare("SELECT name FROM sqlite_master WHERE name='marketplace_offers'").first()).toBeNull();
  await applyD1Migrations(other,bindings.TEST_MIGRATIONS);
  expect(await other.prepare("SELECT name FROM sqlite_master WHERE name='marketplace_offers'").first()).not.toBeNull();
  const f=await fixture(0);
  expect((await f.accept(await f.quote())).status).toBe(201);
  await expect(down(db)).rejects.toThrow(/CHECK/);
  expect(await db.prepare("SELECT count(*) AS n FROM marketplace_orders WHERE release_id=?").bind(f.release).first("n")).toBe(1);
});

it("rechecks offer terms at the insert after the preliminary lookup",async () => {
  const f=await fixture(), ref=await f.quote();
  const raceDb = {
    prepare: db.prepare.bind(db),
    withSession: () => {
      const session=db.withSession("first-primary");
      return {
        prepare(sql:string) {
          const statement=session.prepare(sql);
          if (!sql.includes("INSERT INTO marketplace_orders")) return statement;
          return {bind:(...args:unknown[])=>({first:async ()=>{
            await db.prepare("UPDATE marketplace_releases SET price_minor=1300 WHERE id=?").bind(f.release).run();
            return statement.bind(...args).first();
          }})};
        },
      };
    },
  } as unknown as D1Database;
  const request=new Request(origin+"/api/orders",{method:"POST",
    headers:{Origin:origin,Cookie:`max_session=${f.token}`,"Content-Type":"application/json"},
    body:JSON.stringify({releaseId:f.release,reviewRef:ref}),
  });
  expect(await (await worker.fetch(request,{...f.config,DB:raceDb})).json()).toMatchObject({code:"OFFER_CHANGED"});
  expect(await db.prepare("SELECT id FROM marketplace_orders WHERE release_id=?").bind(f.release).first()).toBeNull();
  expect(f.provider).not.toHaveBeenCalled();
});

it("serializes in-flight dispatch, keeps ref after withdrawal, and holds an expired retry window",async () => {
  const f=await fixture(), ref=await f.quote();
  const {id}=await (await f.accept(ref)).json() as {id:string};
  const path=`/api/orders/${id}/checkout`;
  let entered!:()=>void, finish!:()=>void;
  const waiting=new Promise<void>(resolve=>{entered=resolve;});
  const hold=new Promise<void>(resolve=>{finish=resolve;});
  f.provider.mockImplementationOnce(async ()=>{
    entered();
    await hold;
    return Response.json({id:"inflight",url:"https://checkout.stripe.com/test",testMode:true});
  });
  const first=f.call(path,{});
  await waiting;
  try {
    expect((await f.call(path,{})).status).toBe(409);
    await db.prepare("UPDATE marketplace_releases SET withdrawn_at=CURRENT_TIMESTAMP WHERE id=?").bind(f.release).run();
  } finally { finish(); }
  expect((await first).status).toBe(409);
  expect(await db.prepare("SELECT provider_ref FROM marketplace_orders WHERE id=?").bind(id).first("provider_ref")).toBe("inflight");
  expect(f.provider).toHaveBeenCalledTimes(1);

  const g=await fixture();
  const gOrder=await (await g.accept(await g.quote())).json() as {id:string};
  await db.prepare("UPDATE marketplace_orders SET checkout_started_at=? WHERE id=?").bind(Date.now()-82800001,gOrder.id).run();
  expect((await g.call(`/api/orders/${gOrder.id}/checkout`,{})).status).toBe(409);
  expect(g.provider).not.toHaveBeenCalled();
});

it("bounds concurrent review issuance, prunes stale rows and retains accepted receipt replay", async () => {
  const f=await fixture(0), ref=await f.quote();
  expect((await f.accept(ref)).status).toBe(201);
  await db.prepare("UPDATE marketplace_offer_reviews SET issued_at=0,expires_at=0 WHERE ref_hash=?").bind(await sha256(ref)).run();
  const responses=await Promise.all(Array.from({length:31},()=>f.review()));
  expect(responses.filter(r=>r.status===201)).toHaveLength(30);
  expect(responses.filter(r=>r.status===429)).toHaveLength(1);
  expect(await db.prepare("SELECT ref_hash FROM marketplace_offer_reviews WHERE ref_hash=?").bind(await sha256(ref)).first()).toBeNull();
  expect(await (await f.accept(ref)).json()).toMatchObject({status:"paid",replayed:true});
  expect(f.provider).not.toHaveBeenCalled();
});

it("keeps synthetic scheduled and withdrawn releases out of discovery and invalidates old quotes", async () => {
  const f = await fixture();
  const setPublication = (date: string) => db.prepare(
    "UPDATE marketplace_releases SET published_at=? WHERE id=?",
  ).bind(date, f.release).run();
  const hidden = async () => {
    expect((await f.call("/api/products/" + f.release)).status).toBe(404);
    expect((await f.call("/api/creators/" + f.creator)).status).toBe(404);
    const page = await (await f.call("/api/media")).json<{ items: { id: string }[] }>();
    expect(page.items.some(item => item.id === f.release)).toBe(false);
    expect((await f.review()).ok).toBe(false);
  };
  await setPublication("2999-01-01");
  await hidden();
  await setPublication("2020-01-01");
  expect((await f.call("/api/products/" + f.release)).status).toBe(200);
  const ref = await f.quote();
  await db.prepare("UPDATE marketplace_releases SET withdrawn_at=CURRENT_TIMESTAMP WHERE id=?").bind(f.release).run();
  await hidden();
  expect((await f.accept(ref)).status).toBe(409);
  expect(f.provider).not.toHaveBeenCalled();
});

it("reports synthetic reviewed free access separately from paid orders and actual delivery", async () => {
  const f = await fixture(0);
  expect((await f.accept(await f.quote())).status).toBe(201);
  const rows = await db.prepare(report).all<{ reference: string; observations: string }>();
  const row = rows.results.find(item => item.reference === f.release)!;
  expect(JSON.parse(row.observations)).toMatchObject({
    reviewedOrders: 1, free: 1, paidNonzero: 0, successfulResolutions: 0, creatorId: f.creator,
  });
  expect(JSON.stringify(row)).not.toContain(f.buyer);
});
