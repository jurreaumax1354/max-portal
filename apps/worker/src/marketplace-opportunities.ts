import {
  advance,
  receive,
  type Interest,
  type Opportunity,
  type Stage,
} from "../../../icvs/mmos/marketplace-interest";
import { customer, readObject } from "./customer-auth";
import { staffIdentity } from "./access";
import { error, media, publications, stale } from "./marketplace-publications";
import type { Env } from "./types";

const base = "/api/marketplace/";
const current =
  "SELECT * FROM marketplace_opportunity_activity WHERE opportunity_id=o.id ORDER BY version DESC LIMIT 1";
const records = `SELECT o.id,o.customer_id AS customerId,o.submission,r.title,r.category,r.source_digest AS assetDigest,
 (SELECT json_group_array(json_object('stage',stage,'actor',actor,'team',team,'note',note,'at',at)) FROM
 (SELECT * FROM marketplace_opportunity_activity WHERE opportunity_id=o.id ORDER BY version)) AS history
 FROM marketplace_opportunities o JOIN marketplace_listing_revisions r USING(listing_id,revision)`;
type Row = {
  id: string;
  customerId: string;
  title: string;
  category: string;
  assetDigest: string;
  submission: string;
  history: string;
};
function unpack(row: Row): Opportunity {
  const submission: Interest = JSON.parse(row.submission);
  return {
    id: row.id,
    customerId: row.customerId,
    submission,
    history: JSON.parse(row.history),
    listing: {
      id: submission.listingId,
      revision: submission.revision,
      title: row.title,
      category: row.category,
      assetDigest: row.assetDigest,
      state: "published",
    },
  };
}

export async function storefront(request: Request, env: Env) {
  const url = new URL(request.url),
    path = url.pathname;
  const image = path.match(/^\/api\/marketplace\/media\/([a-f0-9-]{36})$/);
  if (image)
    return request.method === "GET"
      ? media(env, image[1])
      : error("Method not allowed", 405);
  const withdrawal = path.match(
    /^\/api\/marketplace\/interests\/([a-f0-9-]{36})\/withdraw$/,
  );
  if (!withdrawal && path !== base + "interests") return null;
  const user = await customer(request, env);
  if (!user) return error("Sign in required", 401);
  const db = env.DB;
  if (!withdrawal && request.method === "GET") {
    const rows = await db
      .prepare(
        `SELECT o.id,r.title,r.revision,o.created_at AS createdAt,
 (SELECT CASE WHEN stage IN ('withdrawn','closed') THEN stage ELSE 'received' END FROM (${current})) AS status
 FROM marketplace_opportunities o JOIN marketplace_listing_revisions r USING(listing_id,revision) WHERE o.customer_id=? ORDER BY o.created_at DESC LIMIT 100`,
      )
      .bind(user.id)
      .all();
    return Response.json({ items: rows.results });
  }
  if (request.method !== "POST") return error("Method not allowed", 405);
  if (request.headers.get("Origin") !== url.origin)
    return error("Same origin required", 403);
  const body = await readObject(request).catch(() => null);
  if (!body) return error("Invalid submission");
  if (withdrawal) {
    if (Object.keys(body).length) return error("Unexpected fields");
    const id = withdrawal[1];
    await db
      .prepare(
        `INSERT INTO marketplace_opportunity_activity
 SELECT o.id,a.version+1,'withdrawn',a.team,o.customer_id,'',? FROM marketplace_opportunities o
 JOIN marketplace_opportunity_activity a ON a.opportunity_id=o.id WHERE o.id=? AND o.customer_id=?
 AND a.version=(SELECT max(version) FROM marketplace_opportunity_activity WHERE opportunity_id=o.id)
 AND a.stage NOT IN ('closed','withdrawn')`,
      )
      .bind(new Date().toISOString(), id, user.id)
      .run();
    const row = await db
      .prepare(
        `SELECT (SELECT stage FROM (${current})) AS stage FROM marketplace_opportunities o WHERE id=? AND customer_id=?`,
      )
      .bind(id, user.id)
      .first();
    return !row
      ? error("Not found", 404)
      : row.stage === "withdrawn"
        ? Response.json({ id })
        : stale();
  }
  const input = body as Interest;
  if (
    Object.keys(body).length !== 6 ||
    typeof input.listingId !== "string" ||
    !/^listing-[a-f0-9-]{36}$/.test(input.listingId) ||
    !Number.isSafeInteger(input.revision) ||
    typeof input.key !== "string"
  )
    return error("Invalid listing or request");
  const listing = await db
    .prepare(
      "SELECT listing_id AS id,revision,title,category,source_digest AS assetDigest,'published' AS state FROM marketplace_listing_revisions WHERE listing_id=? AND revision=?",
    )
    .bind(input.listingId, input.revision)
    .first<Opportunity["listing"]>();
  if (!listing) return stale();
  let item;
  try {
    item = receive({ domain: "customer", id: user.id }, listing, input);
  } catch {
    return error("Invalid submission");
  }
  const payload = JSON.stringify(item.submission);
  const result = await db
    .prepare(
      `INSERT INTO marketplace_opportunities
 SELECT ?,?,listing_id,revision,?,?,?,? FROM marketplace_current_listings
 WHERE listing_id=? AND revision=? AND
 (SELECT count(*) FROM marketplace_opportunities WHERE customer_id=? AND created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour'))<20
 ON CONFLICT(customer_id,request_key) DO NOTHING`,
    )
    .bind(
      item.id,
      user.id,
      input.key,
      payload,
      item.history[0].team,
      item.history[0].at,
      listing.id,
      listing.revision,
      user.id,
    )
    .run();
  if (result.meta.changes)
    return Response.json({ id: item.id }, { status: 201 });
  const replay = await db
    .prepare(
      "SELECT id,submission FROM marketplace_opportunities WHERE customer_id=? AND request_key=?",
    )
    .bind(user.id, input.key)
    .first();
  if (replay)
    return replay.submission === payload
      ? Response.json({ id: replay.id })
      : stale();
  return (await db
    .prepare(
      "SELECT 1 FROM marketplace_current_listings WHERE listing_id=? AND revision=?",
    )
    .bind(listing.id, listing.revision)
    .first())
    ? error("Hourly limit reached", 429)
    : stale();
}

export async function office(request: Request, env: Env) {
  const url = new URL(request.url),
    path = url.pathname;
  const listing = path.match(
    /^\/api\/marketplace\/listings(?:\/(listing-[a-f0-9-]{36})\/(revisions|transitions))?$/,
  );
  const activity = path.match(
    /^\/api\/marketplace\/opportunities\/([a-f0-9-]{36})\/activity$/,
  );
  if (!listing && !activity && path !== base + "opportunities") return null;
  const actor = await staffIdentity(request, env);
  if (actor?.role !== "Governor")
    return error("Governor required", actor ? 403 : 401);
  if (listing)
    return publications(request, env, actor.id, listing[1], listing[2]);
  const db = env.DB;
  if (!activity && request.method === "GET") {
    const cursor = Number(url.searchParams.get("cursor") ?? 0),
      team = url.searchParams.get("team");
    if (
      !Number.isSafeInteger(cursor) ||
      cursor < 0 ||
      (team !== null && team !== "MAX-COMMERCE" && team !== "MAX-ART")
    )
      return error("Invalid filter");
    const rows = await db
      .prepare(
        `${records} WHERE (? IS NULL OR (SELECT team FROM (${current}))=?)
 ORDER BY o.rowid DESC LIMIT 21 OFFSET ?`,
      )
      .bind(team, team, cursor)
      .all<Row>();
    return Response.json({
      items: rows.results.slice(0, 20).map(unpack),
      nextCursor: rows.results.length > 20 ? cursor + 20 : null,
    });
  }
  if (!activity || request.method !== "POST")
    return error("Method not allowed", 405);
  const body = await readObject(request).catch(() => null);
  if (
    !body ||
    Object.keys(body).length !== 4 ||
    typeof body.stage !== "string" ||
    typeof body.team !== "string" ||
    typeof body.note !== "string" ||
    typeof body.version !== "number"
  )
    return error("Invalid activity");
  const row = await db
    .prepare(records + " WHERE o.id=?")
    .bind(activity[1])
    .first<Row>();
  if (!row) return error("Not found", 404);
  let event;
  try {
    event = advance(
      { ...actor, domain: "staff" },
      unpack(row),
      body.version,
      body.stage as Stage,
      body.team,
      body.note,
    ).history.at(-1)!;
  } catch {
    return stale();
  }
  const result = await db
    .prepare(
      "INSERT INTO marketplace_opportunity_activity VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING",
    )
    .bind(
      row.id,
      body.version + 1,
      event.stage,
      event.team,
      actor.id,
      event.note,
      event.at,
    )
    .run();
  return result.meta.changes ? Response.json({ id: row.id }) : stale();
}
