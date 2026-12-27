import { globe, type City } from "../../../contracts/globe";
import type { Identity } from "../../../max-core/identity/Identity";
import { commercialClearance, hasCommercialClearance } from "../../../icvs/mmos/marketplace-hold";
import type { Env } from "./types";
import { customer, customerAuth, readObject } from "./customer-auth";
import { issueReview, jsonError } from "./marketplace-offers";
import { acceptOrder, beginCheckout } from "./marketplace-order-acceptance";

const columns = `r.id,r.slug,r.title,r.summary,r.type,r.price_minor AS priceMinor,r.currency,r.published_at AS publishedAt,
 c.name AS creatorName,c.slug AS creatorSlug`;
// Enquiry listings are never joined into the payable release or library queries.
const visibleRelease = "r.withdrawn_at IS NULL AND unixepoch(r.published_at) <= unixepoch('now')";
const catalog = `(SELECT ${columns},NULL AS revision,NULL AS mediaId
 FROM marketplace_releases r JOIN marketplace_creators c ON c.id=r.creator_id WHERE ${visibleRelease}
 UNION ALL SELECT listing_id,listing_id,title,summary,category,price_minor,currency,published_at,attribution,NULL,revision,media_id
 FROM marketplace_current_listings) r`;
// Keep the exact legacy release projection for existing catalog consumers.
function publicItem({ revision, mediaId, ...item }: Record<string, unknown>) {
  return revision == null ? item : { ...item, revision, mediaId };
}
const categories: Record<string, string[]> = {
  games: ["game"],
  apps: ["app", "framework"],
  art: ["art", "asset"],
  media: ["media"],
  sports: ["sport", "sports"],
  institute: ["course"],
};
interface Release {
  id: string;
  price_minor: number;
  currency: string;
  download_ref: string;
  title: string;
}
interface Order {
  id: string;
  release_id: string;
  price_minor: number;
  currency: string;
  status: string;
  provider_ref: string | null;
  review_ref_hash: string | null;
}
const json = (value: unknown, status = 200) => Response.json(value, { status });

async function owned(env: Env, customerId: string, releaseId: string) {
  return env.DB.prepare(
    `SELECT l.release_id FROM customer_library l JOIN marketplace_orders o ON o.customer_id=l.customer_id AND o.release_id=l.release_id WHERE l.customer_id=? AND l.release_id=? AND o.status='paid' AND ${commercialClearance}`,
  )
    .bind(customerId, releaseId)
    .first();
}

export async function settleOrder(env: Env, userId: string, order: Order, purpose: "poll" | "delivery" = "poll") {
  if (order.status === "pending" && !order.review_ref_hash) return order;
  const delivery = purpose === "delivery";
  if (delivery && order.status === "paid" && order.price_minor > 0 && (!order.provider_ref || !env.PAYMENTS))
    throw new Error("Missing payment verification");
  if (
    !env.PAYMENTS ||
    !order.provider_ref ||
    order.status === "refunded" ||
    order.status === "failed"
  ) return order;
  const res = await env.PAYMENTS.fetch(
    `https://payments.internal/payments/${encodeURIComponent(order.provider_ref)}`,
    { signal: AbortSignal.timeout(10_000) },
  );
  await env.DB.prepare("UPDATE marketplace_orders SET checked_at=? WHERE id=?")
    .bind(Date.now(), order.id).run();
  if (!res.ok) {
    if (delivery) throw new Error("Payment verification unavailable");
    return order;
  }
  const evidence = await res.json() as {
    orderId?: unknown; sessionId?: unknown; amount?: unknown; currency?: unknown; status?: unknown; testMode?: unknown;
  };
  if (
    (env.MARKETPLACE_DOMAIN && (evidence.testMode !== true || evidence.sessionId !== order.provider_ref)) ||
    (evidence.testMode === true && env.ENVIRONMENT !== "staging") ||
    (evidence.sessionId !== undefined && evidence.sessionId !== order.provider_ref) ||
    evidence.orderId !== order.id || evidence.amount !== order.price_minor ||
    evidence.currency !== order.currency ||
    typeof evidence.status !== "string" || !["pending", "paid", "failed", "refunded"].includes(evidence.status)
  ) throw new Error("Payment evidence mismatch");
  const next = evidence.status;
  if (delivery && order.status === "paid" && next !== "paid" && next !== "refunded")
    throw new Error("Payment verification inconclusive");
  if (next === "pending" || (order.status === "paid" && next !== "refunded")) return order;
  if (next === "paid" && !(await hasCommercialClearance(env.DB.withSession("first-primary"))))
    return order;
  const transition = env.DB.prepare(`UPDATE marketplace_orders SET status=?
    WHERE id=? AND customer_id=? AND (status='pending' OR (status='paid' AND ?='refunded'))
      ${next === "paid" ? `AND ${commercialClearance}` : ""}`)
      .bind(next, order.id, userId, next);
  if (next === "paid") {
    await env.DB.batch([
      transition,
      env.DB.prepare(`INSERT OR IGNORE INTO customer_library(customer_id,release_id)
        SELECT customer_id,release_id FROM marketplace_orders
        WHERE id=? AND customer_id=? AND status='paid' AND ${commercialClearance}`)
        .bind(order.id, userId),
    ]);
  } else {
    await transition.run();
  }
  const stored = await env.DB.prepare("SELECT status FROM marketplace_orders WHERE id=?")
    .bind(order.id).first<{ status: string }>();
  return { ...order, status: stored?.status ?? order.status };
}

// Recheck at the delivery boundary even if the customer never reopened the order.
export async function refreshDeliveryPayment(env: Env, customerId: string, releaseId: string) {
  const order = await env.DB.prepare(
    "SELECT * FROM marketplace_orders WHERE customer_id=? AND release_id=? AND status='paid'",
  ).bind(customerId, releaseId).first<Order>();
  if (!order || !(await hasCommercialClearance(env.DB.withSession("first-primary")))) return false;
  return (await settleOrder(env, customerId, order, "delivery")).status === "paid" &&
    await hasCommercialClearance(env.DB.withSession("first-primary"));
}

export async function marketplaceApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url), path = url.pathname;
  const auth = await customerAuth(request, env, path);
  if (auth) return auth;
  const category = path.slice("/api/".length);
  if (path === "/api/products" || Object.hasOwn(categories, category)) {
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
    const offset = Number(url.searchParams.get("cursor") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 24);
    const q = url.searchParams.get("q") ?? "";
    if (!Number.isInteger(offset) || offset < 0 || offset > 1_000_000 ||
      !Number.isInteger(limit) || limit < 1 || limit > 100 || q.length > 100)
      return json({ error: "Invalid catalog query" }, 400);
    const types = categories[category];
    const filter = types ? ` AND r.type IN (${types.map(() => "?").join(",")})` : "";
    const items = (await env.DB.prepare(
      `SELECT * FROM ${catalog} WHERE (r.title LIKE ? OR r.summary LIKE ?)${filter} ORDER BY r.publishedAt DESC,r.id LIMIT ? OFFSET ?`,
    ).bind(`%${q}%`, `%${q}%`, ...(types ?? []), limit + 1, offset).all()).results;
    return json({ items: items.slice(0, limit).map(publicItem), nextCursor: items.length > limit ? offset + limit : null });
  }
  const product = path.match(/^\/api\/products\/([a-z0-9-]+)$/);
  if (product) {
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
    const item = await env.DB.prepare(
      `SELECT * FROM ${catalog} WHERE r.slug=?`,
    ).bind(product[1]).first<{ id: string; revision?: number }>();
    if (item?.revision) return json({ ...item, reviews: [] });
    if (!item) return json({ error: "Product not found" }, 404);
    const reviews = (await env.DB.prepare(
      "SELECT a.name,v.rating,v.body,v.updated_at AS updatedAt FROM marketplace_reviews v JOIN customer_accounts a ON a.id=v.customer_id WHERE v.release_id=? ORDER BY v.updated_at DESC LIMIT 50",
    ).bind(item.id).all()).results;
    return json({ ...publicItem(item), reviews });
  }
  const creator = path.match(/^\/api\/creators\/([a-z0-9-]+)$/);
  if (creator) {
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
    const profile = await env.DB.prepare(
      `SELECT c.name,c.slug,c.bio FROM marketplace_creators c WHERE c.slug=? AND EXISTS(SELECT 1 FROM marketplace_releases r WHERE r.creator_id=c.id AND ${visibleRelease})`,
    ).bind(creator[1]).first();
    if (!profile) return json({ error: "Creator not found" }, 404);
    const items = (await env.DB.prepare(
      `SELECT ${columns} FROM marketplace_releases r JOIN marketplace_creators c ON c.id=r.creator_id WHERE c.slug=? AND ${visibleRelease} ORDER BY r.published_at DESC LIMIT 100`,
    ).bind(creator[1]).all()).results;
    return json({ ...profile, items });
  }
  if (!/^\/api\/(account|library|downloads|orders|reviews|offers)(\/|$)/.test(path))
    return json({ error: "Not found" }, 404);
  const user = await customer(request, env);
  if (!user) return json({ error: "Sign in to your MAX account" }, 401);
  if (path === "/api/account/world") {
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
    // Only the authenticated customer can inspect their own local persona.
    // Do not forward the subject, resolve other users or grant staff privileges.
    const subject: Pick<Identity, "id"> = user;
    const city = url.searchParams.get("city");
    if (!subject.id || !city || !Object.hasOwn(globe.cities, city))
      return json({ error: "Unknown environment" }, 404);
    return Response.json({
      city, visibility: "self", archetype: globe.cities[city as City].archetype,
    }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const checkoutPath = path.match(/^\/api\/orders\/([a-f0-9-]{36})\/checkout$/);
  if (request.method === "POST" && (path === "/api/offers/review" || path === "/api/orders" || checkoutPath)) {
    if (env.ENVIRONMENT !== "staging")
      return jsonError(503, "SERVICE_UNAVAILABLE", "Marketplace purchasing is unavailable.");
    const db = env.DB.withSession("first-primary");
    if (path === "/api/offers/review") return issueReview(db, request, user.id);
    if (checkoutPath) return beginCheckout(db, env, request, user.id, checkoutPath[1]);
    return acceptOrder(db, env, request, user.id);
  }
  if (path === "/api/account") {
    if (request.method === "GET") return json(user);
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
    const body = await readObject(request);
    if (typeof body.name !== "string" || body.name.trim().length < 2 || body.name.trim().length > 80)
      return json({ error: "Name must be 2–80 characters" }, 400);
    await env.DB.prepare("UPDATE customer_accounts SET name=? WHERE id=?").bind(body.name.trim(), user.id).run();
    return json({ ...user, name: body.name.trim() });
  }
  if (path === "/api/library" && request.method === "GET") {
    const hidden = url.searchParams.get("hidden") === "true" ? 1 : 0;
    return json((await env.DB.prepare(
      `SELECT ${columns},l.hidden FROM customer_library l JOIN marketplace_releases r ON r.id=l.release_id JOIN marketplace_creators c ON c.id=r.creator_id JOIN marketplace_orders o ON o.customer_id=l.customer_id AND o.release_id=l.release_id WHERE l.customer_id=? AND l.hidden=? AND o.status='paid' AND r.withdrawn_at IS NULL AND ${commercialClearance} ORDER BY l.granted_at DESC`,
    ).bind(user.id, hidden).all()).results);
  }
  const library = path.match(/^\/api\/library\/([^/]+)$/);
  if (library && request.method === "POST") {
    const body = await readObject(request);
    if (typeof body.hidden !== "boolean") return json({ error: "Choose whether to hide this product" }, 400);
    const result = await env.DB.prepare(`UPDATE customer_library SET hidden=? WHERE customer_id=? AND release_id=? AND (?=1 OR ${commercialClearance})`)
      .bind(body.hidden ? 1 : 0, user.id, library[1], body.hidden ? 1 : 0).run();
    return result.meta.changes ? json({ success: true }) : json({ error: "Library item not found" }, 404);
  }
  if (path === "/api/orders" && request.method === "GET")
    return json((await env.DB.prepare(
      "SELECT o.id,o.price_minor AS priceMinor,o.currency,o.status,r.title,o.created_at AS createdAt FROM marketplace_orders o JOIN marketplace_releases r ON r.id=o.release_id WHERE o.customer_id=? ORDER BY o.created_at DESC LIMIT 100",
    ).bind(user.id).all()).results);
  const orderPath = path.match(/^\/api\/orders\/([^/]+)$/);
  if (orderPath && request.method === "GET") {
    const order = await env.DB.prepare("SELECT * FROM marketplace_orders WHERE id=? AND customer_id=?")
      .bind(orderPath[1], user.id).first<Order>();
    if (!order) return json({ error: "Order not found" }, 404);
    const updated = await settleOrder(env, user.id, order);
    return json({ id: updated.id, status: updated.status });
  }
  if (["/api/downloads", "/api/reviews"].includes(path) && request.method === "POST") {
    const body = await readObject(request);
    if (typeof body.releaseId !== "string" || body.releaseId.length > 120) return json({ error: "Choose a product" }, 400);
    const release = await env.DB.prepare("SELECT * FROM marketplace_releases WHERE id=? AND withdrawn_at IS NULL")
      .bind(body.releaseId).first<Release>();
    if (!release) return json({ error: "Product not found" }, 404);
    const order = await env.DB.prepare("SELECT * FROM marketplace_orders WHERE customer_id=? AND release_id=?")
      .bind(user.id, release.id).first<Order>();
    if (order) await settleOrder(env, user.id, order, path === "/api/downloads" ? "delivery" : "poll");
    if (!(await owned(env, user.id, release.id))) return json({ error: "This product is not in your library" }, 403);
    if (path === "/api/reviews") {
      if (!Number.isInteger(body.rating) || Number(body.rating) < 1 || Number(body.rating) > 5 || typeof body.body !== "string" || body.body.trim().length < 5 || body.body.length > 2000)
        return json({ error: "Choose a rating from 1–5 and write 5–2000 characters" }, 400);
      await env.DB.prepare("INSERT INTO marketplace_reviews(customer_id,release_id,rating,body) VALUES (?,?,?,?) ON CONFLICT(customer_id,release_id) DO UPDATE SET rating=excluded.rating,body=excluded.body,updated_at=CURRENT_TIMESTAMP")
        .bind(user.id, release.id, body.rating, body.body.trim()).run();
      return json({ success: true });
    }
    if (!env.DOWNLOADS) return json({ error: "Downloads are temporarily unavailable" }, 503);
    if (!(await hasCommercialClearance(env.DB.withSession("first-primary"))))
      return json({ error: "Downloads are temporarily unavailable" }, 503);
    const grant = await env.DOWNLOADS.fetch("https://downloads.internal/grant", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customerId: user.id, releaseId: release.id, reference: release.download_ref, expiresIn: 300 }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!grant.ok) return json({ error: "Download could not be prepared" }, 503);
    const result = await grant.json() as { url?: unknown };
    if (typeof result.url !== "string" || !/^https:\/\//.test(result.url)) throw new Error("Invalid download grant");
    const logged = await env.DB.prepare(`INSERT INTO marketplace_downloads(id,customer_id,release_id) SELECT ?,?,? WHERE ${commercialClearance} RETURNING id`).bind(crypto.randomUUID(), user.id, release.id).all();
    if (logged.results.length !== 1 || !(await hasCommercialClearance(env.DB.withSession("first-primary"))))
      return json({ error: "Downloads are temporarily unavailable" }, 503);
    return json({ url: result.url });
  }
  if (path === "/api/downloads" && request.method === "GET")
    return json((await env.DB.prepare("SELECT d.id,r.title,r.slug,d.release_id AS releaseId,d.created_at AS createdAt FROM marketplace_downloads d JOIN marketplace_releases r ON r.id=d.release_id WHERE d.customer_id=? ORDER BY d.created_at DESC LIMIT 100")
      .bind(user.id).all()).results);
  return json({ error: "Method not allowed" }, 405);
}

export async function reconcilePayments(env: Env) {
  if (!env.PAYMENTS) return;
  const orders = (await env.DB.prepare("SELECT * FROM marketplace_orders WHERE provider_ref IS NOT NULL AND (status='paid' OR (status='pending' AND review_ref_hash IS NOT NULL)) ORDER BY checked_at,id LIMIT 50")
    .all<Order & { customer_id: string }>()).results;
  for (const order of orders) {
    try { await settleOrder(env, order.customer_id, order); }
    catch {
      await env.DB.prepare("UPDATE marketplace_orders SET checked_at=? WHERE id=?").bind(Date.now(), order.id).run();
    }
  }
}
