import { readMarketplace } from "./marketplace-domain";
import { sha256 } from "./access";
import type { Env } from "./types";

export const oversightPath = "/api/marketplace/operations";
const departments = {
  inspect: "operations",
  operations: "operations",
  catalogue: "catalogue",
  orders: "support",
  accounts: "support",
  revenue: "finance",
  payments: "finance",
  reconciliation: "finance",
  authorization: "security",
  audit: "audit",
  delivery: "support",
  events: "audit",
  escalate: "operations",
} as const;

// Authenticated identity comes exclusively from protectPortal. Assignments are
// privately provisioned, never request claims. No default role inheritance.
export async function oversight(
  req: Request,
  env: Env,
  actor: { role: string; id: string },
) {
  const url = new URL(req.url),
    params = url.searchParams;
  const view = (params.get("view") ?? "operations") as keyof typeof departments;
  const resource = params.get("resource") ?? "aggregate";
  const record =
    view === "accounts" ||
    view === "orders" ||
    view === "payments" ||
    view === "reconciliation" ||
    view === "delivery" ||
    view === "escalate";
  const cursor = params.get("after") ?? "0";
  const principal = actor.role + ":" + actor.id;
  const scope = JSON.stringify([
    env.MARKETPLACE_DOMAIN,
    "MAX-MARKETPLACE",
    departments[view],
    Object.hasOwn(departments, view) ? view : "unknown",
    /^[a-zA-Z0-9_:-]{1,96}$/.test(resource) ? resource : "invalid",
  ]);
  const audit = (status: number) =>
    env.DB.prepare(
      "INSERT INTO access_audit(id,actor,action,resource,status) VALUES(?,?,?,?,?)",
    )
      .bind(crypto.randomUUID(), principal, "oversight", scope, status)
      .run();
  async function deny() {
    await audit(403);
    return Response.json({ error: "Access denied" }, { status: 403 });
  }
  if (
    !env.MARKETPLACE_DOMAIN ||
    env.MARKETPLACE_DOMAIN === "production" ||
    url.pathname !== oversightPath ||
    !Object.hasOwn(departments, view) ||
    req.method !== (view === "escalate" ? "POST" : "GET") ||
    [...params.keys()].some(
      (k) =>
        !["view", "resource", "after"].includes(k) ||
        params.getAll(k).length !== 1,
    ) ||
    (record
      ? resource === "aggregate" ||
        !(
          view === "accounts"
            ? /^customer:[a-f0-9]{64}$/
            : /^[a-zA-Z0-9_-]{1,96}$/
        ).test(resource)
      : resource !== "aggregate") ||
    !/^(0|[1-9]\d{0,12})$/.test(cursor) ||
    (view !== "events" && params.has("after"))
  )
    return deny();
  if (actor.role !== "Governor") {
    let grants;
    try {
      grants = JSON.parse(env.MARKETPLACE_GRANTS ?? "[]");
    } catch {
      return deny();
    }
    if (!Array.isArray(grants)) return deny();
    const matched = grants.filter(
      (g) =>
        g?.principal === principal &&
        g.environment === env.MARKETPLACE_DOMAIN &&
        g.project === "MAX-MARKETPLACE" &&
        g.department === departments[view] &&
        g.action === view &&
        g.resource === resource,
    );
    const [permission] = matched;
    if (
      matched.length !== 1 ||
      permission.revoked !== false ||
      !Number.isSafeInteger(permission.until) ||
      permission.until <= Date.now()
    )
      return deny();
  }
  if (view === "authorization") {
    await audit(200);
    return Response.json({
      principal,
      project: "MAX-MARKETPLACE",
      environment: env.MARKETPLACE_DOMAIN,
      controlConfigured: !!env.MARKETPLACE_CONTROL,
      controlRevoked: env.MARKETPLACE_CONTROL_REVOKED !== "false",
      expires: Number(env.MARKETPLACE_CONTROL_UNTIL) || null,
    });
  }
  if (view === "audit") {
    const rows = await env.DB.prepare(
      "SELECT id,actor,action,status,created_at FROM access_audit WHERE action IN ('oversight','marketplace.review.requested') ORDER BY rowid DESC LIMIT 100",
    ).all();
    await audit(200);
    return Response.json(rows.results);
  }
  if (view === "escalate") {
    // Record an investigation request for Governor review; never mutate commerce.
    const id = "review:" + (await sha256(JSON.stringify([principal, scope])));
    await env.DB.prepare(
      "INSERT OR IGNORE INTO access_audit(id,actor,action,resource,status) VALUES(?,?,'marketplace.review.requested',?,202)",
    )
      .bind(id, principal, scope)
      .run();
    return Response.json(
      { id, state: "governor_review_required" },
      { status: 202 },
    );
  }
  const response = await readMarketplace(
    env,
    record
      ? `${view}/${resource}`
      : view === "events"
        ? `events/${cursor}`
        : view,
  );
  await audit(response.status);
  if (view === "operations" && actor.role !== "Governor" && response.ok) {
    // The legacy aggregate also includes protected financial totals.
    const { products, sampledAt } = await response.json<{
      products: unknown[];
      sampledAt: string;
    }>();
    return Response.json({ products, sampledAt });
  }
  return response;
}
