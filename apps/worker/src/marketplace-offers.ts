import { sha256 } from "./access";
import { cookie, readObject } from "./customer-auth";

export const reviewLifetime = 600_000;
export const jsonError = (status: number, code: string, error: string, extra = {}) =>
  Response.json({ code, error, ...extra }, { status });

export const eligibleOffer = `v.qualification='eligible' AND v.withdrawn_at IS NULL
 AND unixepoch(v.published_at)*1000<=clock.now AND v.starts_at<=clock.now AND v.ends_at>clock.now
 AND typeof(v.price_minor)='integer' AND v.price_minor BETWEEN 0 AND 99999999 AND v.currency='USD'
 AND length(trim(json_extract(v.terms,'$.releaseTitle'))) BETWEEN 1 AND 200
 AND length(trim(json_extract(v.terms,'$.creatorDisplayName'))) BETWEEN 1 AND 200`;
export const liveSession = `EXISTS(SELECT 1 FROM customer_sessions s
 WHERE s.token_hash=? AND s.customer_id=? AND s.expires_at>clock.now)`;
export const dbClock = "SELECT CAST(unixepoch('subsec')*1000 AS INTEGER) AS now";

export const sessionHash = (request: Request) => sha256(cookie(request, "max_session"));
export const releaseKey = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 120;
export const reviewKey = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

export async function jsonBody(request: Request) {
  if (request.headers.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") return null;
  try { return await readObject(request, 2048); } catch { return null; }
}

export async function issueReview(db: D1DatabaseSession, request: Request, customer: string) {
  const body = await jsonBody(request);
  if (!body || Object.keys(body).length !== 1 || !releaseKey(body.releaseId))
    return jsonError(400, "INVALID_REQUEST", "Choose a product to review.");
  const token = String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)));
  const ref = btoa(token).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  const rates = await db.batch([
    db.prepare(`DELETE FROM marketplace_offer_reviews WHERE ref_hash IN (
      SELECT ref_hash FROM marketplace_offer_reviews WHERE issued_at<=? ORDER BY issued_at LIMIT 50)`)
      .bind(Date.now()-reviewLifetime),
    db.prepare(`INSERT INTO marketplace_offer_reviews(ref_hash,customer_id,release_id,terms,issued_at,expires_at)
      SELECT ?,?,v.release_id,v.terms,clock.now,min(clock.now+?,v.ends_at)
      FROM marketplace_current_offers v CROSS JOIN (${dbClock}) clock
      WHERE v.release_id=? AND ${eligibleOffer} AND ${liveSession}
      AND (SELECT count(*) FROM marketplace_offer_reviews WHERE customer_id=? AND issued_at>clock.now-?)<30
      RETURNING terms,issued_at,expires_at`)
      .bind(await sha256(ref), customer, reviewLifetime, body.releaseId, await sessionHash(request), customer, customer, reviewLifetime),
  ]);
  const result = rates[1].results[0] as { terms: string; issued_at: number; expires_at: number } | undefined;
  if (!result) {
    const limit = await db.prepare("SELECT count(*) AS n FROM marketplace_offer_reviews WHERE customer_id=? AND issued_at>?")
      .bind(customer,Date.now()-reviewLifetime).first<number>("n");
    return limit !== null && limit >= 30
      ? Response.json({code:"REVIEW_RATE_LIMITED",error:"Too many review requests. Try again shortly."},{status:429,headers:{"Retry-After":"60"}})
      : jsonError(404,"OFFER_NOT_AVAILABLE","This offer is unavailable.");
  }
  const offer = JSON.parse(result.terms);
  delete offer.productId;
  return Response.json({reviewRef:ref,issuedAt:result.issued_at,expiresAt:result.expires_at,offer},{status:201});
}
