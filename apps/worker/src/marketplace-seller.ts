import type { Env } from "./types";
import { customer, readObject } from "./customer-auth";
import { sha256, staffIdentity } from "./access";

const columns = `id,title,summary,category,price_minor AS priceMinor,currency,file_name AS fileName,
  file_bytes AS fileBytes,content_sha256 AS contentSha256,status,review_note AS reviewNote,
  created_at AS createdAt,reviewed_at AS reviewedAt`;
const categories = new Set(["game", "app", "art", "asset", "media", "course", "framework"]);
const maxFileBytes = 131_072;
// Count the stored base64 representation, not only the original file length.
const maxStoredBytes = 16 * 1024 * 1024;
const json = (value: unknown, status = 200) => Response.json(value, { status });

export async function sellerApi(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  const withdrawal = path.match(/^\/api\/seller\/submissions\/([a-f0-9-]+)\/withdraw$/);
  if (path !== "/api/seller/submissions" && !withdrawal) return null;
  const user = await customer(request, env);
  if (!user) return json({ error: "Sign in to your MAX account" }, 401);
  if (withdrawal) {
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    const row = await env.DB.prepare(`UPDATE marketplace_seller_submissions SET status='withdrawn',content_base64='' WHERE id=? AND customer_id=? AND status!='withdrawn' RETURNING ${columns}`).bind(withdrawal[1],user.id).first();
    if (row) return json({ item: row });
    const existing = await env.DB.prepare(`SELECT ${columns} FROM marketplace_seller_submissions WHERE id=? AND customer_id=?`).bind(withdrawal[1],user.id).first();
    return existing ? json({ item: existing }) : json({ error: "Submission not found" }, 404);
  }
  if (request.method === "GET") {
    const rows = await env.DB.prepare(`SELECT ${columns} FROM marketplace_seller_submissions WHERE customer_id=? ORDER BY created_at DESC,id LIMIT 100`).bind(user.id).all();
    return json({ items: rows.results, uploadsEnabled: env.MARKETPLACE_SELLER_UPLOADS_ENABLED === "true" });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (env.MARKETPLACE_SELLER_UPLOADS_ENABLED !== "true") return json({ error: "Seller submissions are not enabled yet" }, 503);
  return submit(request, env, user.id, "seller");
}

async function submit(request: Request, env: Env, actorId: string, source: "seller" | "owner"): Promise<Response> {
  const table = source === "seller" ? "marketplace_seller_submissions" : "marketplace_owner_submissions";
  const ownerColumn = source === "seller" ? "customer_id" : "owner_id";
  const key = request.headers.get("Idempotency-Key") ?? "";
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(key)) return json({ error: "A valid Idempotency-Key is required" }, 400);
  let body: Record<string, unknown>;
  try { body = await readObject(request, 180_000); }
  catch (error) {
    if (error instanceof Error && error.message === "Request is too large") return json({ error: "File is too large" }, 413);
    return json({ error: "Invalid submission" }, 400);
  }
  const { title, summary, category, priceMinor, fileName, contentBase64, rightsConfirmed } = body;
  if (typeof title !== "string" || title.trim().length < 2 || title.length > 120 ||
      typeof summary !== "string" || summary.trim().length < 5 || summary.length > 1000 ||
      typeof category !== "string" || !categories.has(category) || rightsConfirmed !== true ||
      !Number.isInteger(priceMinor) || (priceMinor as number) < 0 || (priceMinor as number) > 1_000_000 ||
      typeof fileName !== "string" || fileName.length < 1 || fileName.length > 160 || !/^[a-zA-Z0-9][a-zA-Z0-9 ._-]*$/.test(fileName) ||
      typeof contentBase64 !== "string" || contentBase64.length > Math.ceil(maxFileBytes / 3) * 4 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(contentBase64))
    return json({ error: "Check the submission details and file" }, 400);
  let decoded: string;
  try { decoded = atob(contentBase64); } catch { return json({ error: "Invalid file" }, 400); }
  if (!decoded.length || decoded.length > maxFileBytes || btoa(decoded) !== contentBase64) return json({ error: "File must be between 1 byte and 128 KiB" }, 400);
  const bytes = Uint8Array.from(decoded, (char) => char.charCodeAt(0));
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (x) => x.toString(16).padStart(2, "0")).join("");
  const requestHash = await sha256(JSON.stringify([title.trim(), summary.trim(), category, priceMinor, fileName, digest]));
  const existing = async () => env.DB.prepare(`SELECT ${columns},request_hash AS requestHash FROM ${table} WHERE ${ownerColumn}=? AND request_key=?`).bind(actorId, key).first<Record<string, unknown>>();
  const replay = (row: Record<string, unknown>) => {
    if (row.requestHash !== requestHash) return json({ error: "Idempotency-Key was already used for a different submission" }, 409);
    const { requestHash: _hash, ...item } = row;
    return json({ item, replayed: true });
  };
  const prior = await existing();
  if (prior) return replay(prior);
  const id = crypto.randomUUID();
  try {
    const result = await env.DB.prepare(`INSERT INTO ${table}
      (id,${ownerColumn},request_key,request_hash,title,summary,category,price_minor,currency,file_name,file_bytes,content_sha256,content_base64,rights_confirmed)
      SELECT ?,?,?,?,?,?,?,?,'USD',?,?,?,?,1 WHERE
      (SELECT COUNT(*) FROM ${table} WHERE ${ownerColumn}=? AND status!='withdrawn') < 10 AND
      (SELECT COUNT(*) FROM ${table} WHERE ${ownerColumn}=? AND created_at >= datetime('now','-1 day')) < 20 AND
      (SELECT COALESCE(SUM(length(content_base64)),0) FROM marketplace_seller_submissions) +
      (SELECT COALESCE(SUM(length(content_base64)),0) FROM marketplace_owner_submissions) + ? <= ?
      RETURNING ${columns}`)
      .bind(id,actorId,key,requestHash,title.trim(),summary.trim(),category,priceMinor,fileName,bytes.length,digest,contentBase64,actorId,actorId,contentBase64.length,maxStoredBytes).first();
    if (!result) return json({ error: "Submission storage limit reached" }, 429);
    return json({ item: result, replayed: false }, 201);
  } catch (error) {
    const raced = await existing();
    if (raced) return replay(raced);
    throw error;
  }
}

export async function sellerReviewApi(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (!/^\/api\/marketplace\/(?:owner-)?submissions(?:\/[^/]+\/(?:file|approve|reject|withdraw))?$/.test(path)) return null;
  const identity = await staffIdentity(request, env);
  if (!identity) return json({ error: "Staff sign-in required" }, 401);
  if (identity.role !== "Governor") return json({ error: "Governor permission required" }, 403);
  const ownerRoute = path.startsWith("/api/marketplace/owner-submissions");
  const table = ownerRoute ? "marketplace_owner_submissions" : "marketplace_seller_submissions";
  if (path === "/api/marketplace/owner-submissions" && request.method === "POST") return submit(request, env, identity.id, "owner");
  if (path === "/api/marketplace/submissions") {
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
    const rows = await env.DB.prepare(`SELECT * FROM (SELECT ${columns}, 'seller' AS source, NULL AS ownerId FROM marketplace_seller_submissions UNION ALL SELECT ${columns}, 'owner' AS source, owner_id AS ownerId FROM marketplace_owner_submissions) ORDER BY createdAt DESC,id LIMIT 100`).all();
    return json({ items: rows.results });
  }
  const match = path.match(/^\/api\/marketplace\/(?:owner-)?submissions\/([a-f0-9-]+)\/(file|approve|reject|withdraw)$/);
  if (!match) return json({ error: "Submission not found" }, 404);
  const [, id, action] = match;
  if (action === "withdraw") {
    if (!ownerRoute) return json({ error: "Submission not found" }, 404);
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    const row = await env.DB.prepare(`UPDATE marketplace_owner_submissions SET status='withdrawn',content_base64='' WHERE id=? AND owner_id=? AND status!='withdrawn' RETURNING ${columns}`).bind(id, identity.id).first();
    if (row) return json({ item: row });
    const existing = await env.DB.prepare(`SELECT ${columns} FROM marketplace_owner_submissions WHERE id=? AND owner_id=?`).bind(id, identity.id).first();
    return existing ? json({ item: existing }) : json({ error: "Submission not found" }, 404);
  }
  if (action === "file") {
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
    const row = await env.DB.prepare(`SELECT file_name AS fileName,content_base64 AS contentBase64,content_sha256 AS contentSha256 FROM ${table} WHERE id=? AND status!='withdrawn'`).bind(id).first();
    return row ? json(row) : json({ error: "Submission not found" }, 404);
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let body: Record<string, unknown>;
  try { body = await readObject(request); } catch { return json({ error: "Invalid review" }, 400); }
  if (typeof body.note !== "string" || body.note.trim().length < 5 || body.note.length > 1000) return json({ error: "A review note of 5–1000 characters is required" }, 400);
  const status = action === "approve" ? "approved" : "rejected";
  const row = await env.DB.prepare(`UPDATE ${table} SET status=?,review_note=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending' RETURNING ${columns}`)
    .bind(status,body.note.trim(),identity.id,id).first();
  if (row) return json({ item: row });
  const exists = await env.DB.prepare(`SELECT id FROM ${table} WHERE id=?`).bind(id).first();
  return json({ error: exists ? "Submission was already reviewed" : "Submission not found" }, exists ? 409 : 404);
}
