import { commercialClearance, hasCommercialClearance } from "../../../icvs/mmos/marketplace-hold";
import { sha256 } from "./access";
import type { Env } from "./types";
import { dbClock, eligibleOffer, jsonBody, jsonError, liveSession, releaseKey, reviewKey, sessionHash } from "./marketplace-offers";

type Stored = {id:string; status:string; release_id:string; customer_id:string; price_minor:number; currency:string;
  accepted_terms:string|null; review_ref_hash:string|null; checkout_return_url:string|null; provider_ref:string|null};
const receipt = (order: Stored, replayed: boolean, status = 200) =>
  Response.json({ id: order.id, status: order.status, replayed }, { status });

function accountReturn(env: Env, id: string) {
  try {
    const origin = new URL(env.MARKETPLACE_ORIGIN ?? "");
    if (origin.protocol !== "https:" || origin.username || origin.password) return null;
    return new URL(`/account?order=${id}`,origin).toString();
  } catch { return null; }
}

export async function acceptOrder(db: D1DatabaseSession, env: Env, request: Request, customer: string) {
  const body = await jsonBody(request);
  if (!body || !releaseKey(body.releaseId) || Object.keys(body).some(k => k !== "releaseId" && k !== "reviewRef"))
    return jsonError(400,"INVALID_REQUEST","Choose a product and review its terms.");
  if (!reviewKey(body.reviewRef)) return jsonError(400,"REVIEW_REQUIRED","Review the offer before accepting.");
  const digest = await sha256(body.reviewRef);
  const prior = () => db.prepare("SELECT * FROM marketplace_orders WHERE review_ref_hash=? AND customer_id=?")
    .bind(digest,customer).first<Stored>();
  const replay = (order: Stored) => order.release_id === body.releaseId ? receipt(order,true)
    : jsonError(409,"RELEASE_MISMATCH","The review does not match this release.");
  const saved = await prior();
  if (saved) return replay(saved);
  if (!(await hasCommercialClearance(db))) return jsonError(503,"SERVICE_UNAVAILABLE","Marketplace purchasing is unavailable.");
  const id = crypto.randomUUID();
  const returnUrl = env.PAYMENTS ? accountReturn(env,id) : null;
  const inserted = await db.prepare(`
    INSERT INTO marketplace_orders(id,customer_id,release_id,price_minor,currency,status,review_ref_hash,accepted_terms,reviewed_at,accepted_at,checkout_return_url)
    SELECT ?,q.customer_id,v.release_id,v.price_minor,v.currency,CASE WHEN v.price_minor=0 THEN 'paid' ELSE 'pending' END,
      q.ref_hash,q.terms,q.issued_at,clock.now,CASE WHEN v.price_minor>0 THEN ? ELSE NULL END
    FROM marketplace_offer_reviews q JOIN marketplace_current_offers v ON v.release_id=q.release_id CROSS JOIN (${dbClock}) clock
    WHERE q.ref_hash=? AND q.customer_id=? AND q.release_id=? AND q.expires_at>clock.now AND q.terms=v.terms
      AND ${eligibleOffer} AND ${liveSession} AND ${commercialClearance} AND (v.price_minor=0 OR ? IS NOT NULL)
    ON CONFLICT(customer_id,release_id) DO NOTHING RETURNING id,status`)
    .bind(id,returnUrl,digest,customer,body.releaseId,await sessionHash(request),customer,returnUrl).first<Stored>();
  if (inserted) return receipt(inserted,false,201);
  const won = await prior();
  if (won) return replay(won);
  const q = await db.prepare(`SELECT q.release_id,q.terms,q.expires_at,clock.now,v.terms AS current_terms,
       CASE WHEN ${eligibleOffer} THEN 1 ELSE 0 END AS eligible
       FROM marketplace_offer_reviews q LEFT JOIN marketplace_current_offers v ON v.release_id=q.release_id
       CROSS JOIN (${dbClock}) clock WHERE q.ref_hash=? AND q.customer_id=?`)
    .bind(digest,customer).first<{release_id:string;terms:string;expires_at:number;now:number;current_terms:string|null;eligible:number}>();
  if (!q) return jsonError(404,"REVIEW_NOT_AVAILABLE","Review not available.");
  if (q.release_id !== body.releaseId) return jsonError(409,"RELEASE_MISMATCH","The review does not match this release.");
  if (q.expires_at <= q.now) return jsonError(410,"REVIEW_EXPIRED","Review this offer again.");
  if (!q.eligible) return jsonError(409,"OFFER_UNAVAILABLE","This offer is unavailable.");
  if (q.terms !== q.current_terms) return jsonError(409,"OFFER_CHANGED","The offer changed. Review the current terms before accepting.");
  const order = await db.prepare("SELECT * FROM marketplace_orders WHERE customer_id=? AND release_id=?")
    .bind(customer,body.releaseId).first<Stored>();
  if (order?.status === "paid") return receipt(order,false);
  if (order?.status === "pending") return order.review_ref_hash
    ? jsonError(409,"EXISTING_PENDING","A saved order is pending.",{orderId:order.id,canContinue:order.accepted_terms===q.terms})
    : jsonError(409,"LEGACY_ORDER_REVIEW_REQUIRED","A saved order needs support before it can continue.",{orderId:order.id});
  if (order) return jsonError(409,"ORDER_CLOSED","This order is closed.",{orderId:order.id});
  return jsonError(503,"SERVICE_UNAVAILABLE","Order not confirmed. Check your orders before retrying.");
}

function checkoutDestination(value: unknown,paypal=false) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.origin === (paypal?"https://www.sandbox.paypal.com":"https://checkout.stripe.com") && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export async function beginCheckout(db: D1DatabaseSession, env: Env, request: Request, customer: string, id: string) {
  const body = await jsonBody(request);
  const confirm=env.MARKETPLACE_DOMAIN==="staging"&&body?.step==="confirm"&&Object.keys(body).every(k=>k==="step"||k==="nonce")&&(body.nonce===undefined||typeof body.nonce==="string"&&/^[A-Za-z0-9._:~-]{8,1024}$/.test(body.nonce));
  if (!body || (!confirm&&Object.keys(body).length)) return jsonError(400,"INVALID_REQUEST","Invalid checkout request.");
  const get = () => db.prepare("SELECT * FROM marketplace_orders WHERE id=? AND customer_id=?").bind(id,customer).first<Stored>();
  const order = await get();
  if (!order) return jsonError(404,"ORDER_NOT_AVAILABLE","Order not available.");
  if (order.status === "paid") return Response.json({id,status:"paid"});
  if (order.status !== "pending") return jsonError(409,"ORDER_CLOSED","This order is closed.",{orderId:id});
  if (!order.review_ref_hash || !order.accepted_terms || !order.checkout_return_url)
    return jsonError(409,"LEGACY_ORDER_REVIEW_REQUIRED","A saved order needs support before it can continue.",{orderId:id});
  if (!env.PAYMENTS) return jsonError(503,"SERVICE_UNAVAILABLE","Checkout is unavailable.",{orderId:id});

  if(confirm&&!order.provider_ref?.startsWith("sandbox_"))return jsonError(409,"CHECKOUT_HELD","Start checkout first.");
  const claim = crypto.randomUUID();
  const current = `EXISTS(SELECT 1 FROM marketplace_current_offers v WHERE v.release_id=marketplace_orders.release_id
    AND v.terms=marketplace_orders.accepted_terms AND ${eligibleOffer})`;
  const token = await sessionHash(request);
  const held = await db.prepare(`WITH clock AS (${dbClock}) UPDATE marketplace_orders
    SET checkout_claim=?,checkout_claim_until=(SELECT now+30000 FROM clock),
      checkout_started_at=coalesce(checkout_started_at,(SELECT now FROM clock))
    WHERE id=? AND customer_id=? AND status='pending' AND review_ref_hash IS NOT NULL
      AND EXISTS(SELECT 1 FROM clock WHERE coalesce(checkout_claim_until,0)<=clock.now
        AND (checkout_started_at IS NULL OR checkout_started_at>clock.now-82800000)
        AND ${current} AND ${liveSession} AND ${commercialClearance}) RETURNING id`)
    .bind(claim,id,customer,token,customer).first();
  if (!held) return jsonError(409,"CHECKOUT_HELD","Checkout cannot continue now. Check your saved order.",{orderId:id});

  try {
    if (!(await hasCommercialClearance(env.DB.withSession("first-primary"))))
      return jsonError(409,"CHECKOUT_HELD","Check your saved order before continuing.",{orderId:id});
    const terms = JSON.parse(order.accepted_terms) as {releaseTitle:string};
    const response = await env.PAYMENTS.fetch("https://payments.internal/checkout", {
      method:"POST",headers:{"Content-Type":"application/json","Idempotency-Key":id},
      body:JSON.stringify({orderId:id,customerId:customer,amount:order.price_minor,currency:order.currency,
        title:terms.releaseTitle,returnUrl:order.checkout_return_url,...(confirm?{step:"confirm",nonce:body.nonce}:{})}),signal:AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error("Provider checkout not confirmed");
    const result = await response.json() as {id?:unknown; url?:unknown; testMode?:unknown; submitted?:boolean; handoff?:{provider:string;client:string;location:string}};
    const native=env.MARKETPLACE_DOMAIN==="staging"&&typeof result.id==="string"&&["square","paypal","braintree"].some(p=>result.id==="sandbox_"+p+"_"+id);
    if(confirm){
      if(!native||result.testMode!==true||result.id!==order.provider_ref||result.submitted!==true)throw Error("Confirmation mismatch");
      return Response.json({id,status:"pending",submitted:true});
    }
    const url = checkoutDestination(result.url,native&&result.id==="sandbox_paypal_"+id);
    const h=result.handoff;
    const handoff=native&&h&&["square","braintree"].includes(h.provider)&&result.id==="sandbox_"+h.provider+"_"+id&&typeof h.client==="string"&&typeof h.location==="string"?{provider:h.provider,client:h.client,location:h.location}:null;
    if (result.testMode !== true || typeof result.id !== "string" || !result.id.trim() || result.id.length>200 || (!url&&!handoff))
      throw new Error("Invalid test checkout");
    // Save correlated provider evidence even when an offer changed during dispatch.
    const persisted = await db.prepare(`UPDATE marketplace_orders SET provider_ref=?
      WHERE id=? AND customer_id=? AND checkout_claim=? AND status='pending'
        AND (provider_ref IS NULL OR provider_ref=?) RETURNING id`).bind(result.id,id,customer,claim,result.id).first();
    const stillEligible = persisted && await db.prepare(`SELECT id FROM marketplace_orders CROSS JOIN (${dbClock}) clock
      WHERE id=? AND customer_id=? AND checkout_claim=? AND status='pending' AND ${current} AND ${liveSession} AND ${commercialClearance}`)
      .bind(id,customer,claim,token,customer).first();
    if (!stillEligible) return jsonError(409,"CHECKOUT_HELD","Check your saved order before continuing.",{orderId:id});
    return Response.json({id,status:"pending",...(handoff?{handoff}:{url})});
  } catch {
    return jsonError(503,"CHECKOUT_UNCONFIRMED","Checkout was not confirmed. Check your saved order.",{orderId:id});
  } finally {
    await db.prepare("UPDATE marketplace_orders SET checkout_claim=NULL,checkout_claim_until=NULL WHERE id=? AND checkout_claim=?")
      .bind(id,claim).run();
  }
}
