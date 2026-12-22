import type { Env } from "./types";

// Only disposable schemas are currently approved. Never fall back to a Portal binding.
export async function customerStore(env: Env) {
  const db = env.MARKETPLACE_DB;
  const domain = env.MARKETPLACE_DOMAIN;
  if (
    !domain ||
    !["development", "isolated-test", "staging"].includes(domain) ||
    env.ENV ||
    env.DB ||
    env.SPORTS_API ||
    env.GOVERNOR_API_TOKEN ||
    env.STAFF_CREDENTIALS ||
    env.STAFF_JWT_SECRET ||
    !db ||
    env.ENVIRONMENT !== (domain === "staging" ? "staging" : "local")
  )
    return null;
  const marker = await db
    .prepare(
      `SELECT environment FROM marketplace_domain WHERE id=1 AND mode='disposable'
    AND NOT EXISTS(SELECT 1 FROM sqlite_schema WHERE name IN ('staff_sessions','products','factory_runs','security_audit'))`,
    )
    .first<string>("environment");
  return marker === domain ? db : null;
}

type Action =
  | "catalogue"
  | `events/${string}`
  | `${"orders" | "delivery" | "payments" | "reconciliation" | "accounts"}/${string}`
  | "inspect"
  | "operations"
  | "revenue";
const base = "https://marketplace.internal/v1/";
export async function controlKey(env: Env) {
  const key = env.MARKETPLACE_CONTROL_KEY;
  if (
    !key ||
    key.length < 32 ||
    !env.MARKETPLACE_DOMAIN ||
    env.MARKETPLACE_DOMAIN === "production" ||
    [
      env.DOWNLOADS_SECRET,
      env.STAFF_JWT_SECRET,
      env.SPORTS_TELEMETRY_TOKEN,
      env.GOVERNOR_API_TOKEN,
    ].includes(key) ||
    env.MARKETPLACE_CONTROL_REVOKED !== "false" ||
    !Number.isSafeInteger(Number(env.MARKETPLACE_CONTROL_UNTIL)) ||
    Number(env.MARKETPLACE_CONTROL_UNTIL) <= Date.now()
  )
    return;
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}
export function controlMessage(
  env: Env,
  url: string,
  at: string,
  nonce: string,
) {
  return new TextEncoder().encode(
    JSON.stringify([
      "Portal-OS1",
      "MAX-MARKETPLACE",
      env.MARKETPLACE_DOMAIN,
      "GET",
      url,
      at,
      nonce,
    ]),
  );
}
export function projectionMessage(url: string, nonce: string, raw: string) {
  return new TextEncoder().encode(
    JSON.stringify(["marketplace.response.v1", url, nonce, raw]),
  );
}
export async function readMarketplace(env: Env, action: Action) {
  const unavailable = () =>
    Response.json(
      { error: "Independent Marketplace report unavailable" },
      { status: 503 },
    );
  try {
    const key = await controlKey(env);
    if (!env.MARKETPLACE_CONTROL || !key) return unavailable();
    const url = base + action,
      at = String(Date.now()),
      nonce = crypto.randomUUID();
    const signature = await crypto.subtle.sign(
      "HMAC",
      key,
      controlMessage(env, url, at, nonce),
    );
    const response = await env.MARKETPLACE_CONTROL.fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
      headers: {
        "X-Time": at,
        "X-Nonce": nonce,
        "X-MAC": btoa(String.fromCharCode(...new Uint8Array(signature))),
      },
    });
    if (response.status !== 200 || response.headers.get("X-Request") !== nonce)
      return unavailable();
    const raw = await response.text();
    const stamp = response.headers.get("X-Projection") ?? "";
    if (
      !/^[A-Za-z0-9+/]{43}=$/.test(stamp) ||
      !(await crypto.subtle.verify(
        "HMAC",
        key,
        Uint8Array.from(atob(stamp), (c) => c.charCodeAt(0)),
        projectionMessage(url, nonce, raw),
      ))
    )
      return unavailable();
    return Response.json(JSON.parse(raw), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return unavailable();
  }
}

export async function inspectMarketplace(env: Env) {
  const receipt = await readMarketplace(env, "inspect");
  if (!receipt.ok) return false;
  const body = await receipt.json<Record<string, unknown>>();
  return (
    body.schema === "marketplace.control.v1" &&
    body.owner === "MAX-MARKETPLACE" &&
    body.domain === env.MARKETPLACE_DOMAIN &&
    body.checks === 8
  );
}
