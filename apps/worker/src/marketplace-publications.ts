import type { Env } from "./types";
import { readObject } from "./customer-auth";
import { derivative, digest } from "./marketplace-image";

export const error = (message: string, status = 400) =>
  Response.json({ error: message }, { status });
export const stale = () =>
  error("Unavailable or changed. Refresh before retrying.", 409);

export async function media(env: Env, id: string) {
  const row = await env.DB.prepare(
    "SELECT derivative,media_digest FROM marketplace_public_media WHERE media_id=?",
  )
    .bind(id)
    .first<{ derivative: ArrayBuffer; media_digest: string }>();
  if (
    !row ||
    (await digest(new Uint8Array(row.derivative))) !== row.media_digest
  )
    return error("Image unavailable", 404);
  return new Response(new Uint8Array(row.derivative), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function publications(
  request: Request,
  env: Env,
  actor: string,
  id?: string,
  action?: string,
) {
  const db = env.DB;
  if (request.method === "GET" && !id) {
    const rows = await db
      .prepare(
        `SELECT r.listing_id AS id,r.revision,r.title,r.source,r.submission_id AS submissionId,r.source_digest AS digest,r.media_digest AS mediaDigest,r.attribution,r.published_at AS publishedAt,
 EXISTS(SELECT 1 FROM marketplace_current_listings c WHERE c.media_id=r.media_id) AS active
 FROM marketplace_listing_revisions r ORDER BY r.published_at DESC,r.rowid DESC LIMIT 100`,
      )
      .all();
    return Response.json({ items: rows.results });
  }
  if (request.method !== "POST") return error("Method not allowed", 405);
  const body = await readObject(request).catch(() => null);
  if (
    !body ||
    !Number.isSafeInteger(body.revision) ||
    Number(body.revision) < 1
  )
    return error("Invalid revision");
  const revision = Number(body.revision);
  if (id && action === "transitions") {
    if (body.state !== "withdrawn" || Object.keys(body).length !== 2)
      return error("Invalid transition");
    const result = await db
      .prepare(
        `INSERT INTO marketplace_listing_events(listing_id,revision,actor,event)
 SELECT listing_id,revision,?,'withdrawn' FROM marketplace_current_listings WHERE listing_id=? AND revision=?`,
      )
      .bind(actor, id, revision)
      .run();
    return result.meta.changes ? Response.json({ id, revision }) : stale();
  }
  const { source, submissionId, sourceDigest, attribution } = body;
  if (
    Object.keys(body).length !== 6 ||
    body.publish !== true ||
    (!id && revision !== 1) ||
    (id && revision < 2) ||
    (source !== "owner" && source !== "seller") ||
    typeof submissionId !== "string" ||
    !/^[a-f0-9-]{36}$/.test(submissionId) ||
    typeof sourceDigest !== "string" ||
    !/^[a-f0-9]{64}$/.test(sourceDigest) ||
    typeof attribution !== "string" ||
    !attribution.trim() ||
    attribution.length > 120
  )
    return error("Confirm publication, attribution and approved source");
  const table =
    source === "owner"
      ? "marketplace_owner_submissions"
      : "marketplace_seller_submissions";
  const eligible =
    "id=? AND content_sha256=? AND status='approved' AND rights_confirmed=1 AND reviewed_by IS NOT NULL";
  const record = await db
    .prepare(`SELECT content_base64 FROM ${table} WHERE ${eligible}`)
    .bind(submissionId, sourceDigest)
    .first<{ content_base64: string }>();
  if (!record) return stale();
  let preview;
  try {
    const bytes = Uint8Array.from(atob(record.content_base64), (c) =>
      c.charCodeAt(0),
    );
    if ((await digest(bytes)) !== sourceDigest) return stale();
    preview = await derivative(bytes);
  } catch {
    return error(
      "Use a valid non-interlaced RGB or RGBA PNG up to four megapixels",
      422,
    );
  }
  const listing = id ?? "listing-" + crypto.randomUUID(),
    mediaId = crypto.randomUUID();
  const result = await db
    .prepare(
      `INSERT INTO marketplace_listing_revisions
 (listing_id,revision,source,submission_id,title,summary,category,price_minor,currency,attribution,source_digest,media_id,media_digest,derivative,publisher)
 SELECT ?,?,?,id,title,summary,category,price_minor,currency,?,content_sha256,?,?,?,? FROM ${table}
 WHERE ${eligible} AND (?=1 OR EXISTS(SELECT 1 FROM marketplace_current_listings WHERE listing_id=? AND revision=?-1))
 ON CONFLICT DO NOTHING`,
    )
    .bind(
      listing,
      revision,
      source,
      attribution.trim(),
      mediaId,
      await digest(preview),
      preview,
      actor,
      submissionId,
      sourceDigest,
      revision,
      listing,
      revision,
    )
    .run();
  return result.meta.changes
    ? Response.json({ id: listing, revision, mediaId }, { status: 201 })
    : stale();
}
