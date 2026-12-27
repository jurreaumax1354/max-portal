import { customerStore } from "./marketplace-domain";
import type { Env } from "./types";
import { marketplaceApi, reconcilePayments } from "./marketplace";
import { guardedCheckout, recoverAttempts } from "./marketplace-reconciliation";
import { pinnedDownload } from "./marketplace-artifacts";
import { storefront } from "./marketplace-opportunities";
import { sellerApi } from "./marketplace-seller";
import { chessReviews } from "./chess-reviews";
import { handleWardrobeCheckout } from "./wardrobe-checkout";
import { buildCorsHeaders, resolveAllowedOrigin } from "./cors";
import {
  grantFromRequest,
  resolveMarketplaceDownloadGrant,
} from "./marketplace-downloads";
export { InstantSpaceDurableObject } from "./InstantSpaceDurableObject";
export { MicrokernelProcessActor } from "./kernel";
export { ProductFactoryActor } from "./factory";
// Staging may already own these namespaces from a Portal Worker deployment.
// Keep the original classes available so a storefront deploy preserves their data.
export { ExaSearchQuota } from "./exa-web-gateway.js";
export { WebDomainReader } from "./bemax/web/domain-reader.js";
export { ResearchReaderQuota } from "./research-reader-quota.js";

function allowedOrigins(env: Env): string[] {
  return (env.ALLOWED_ORIGINS ?? env.MARKETPLACE_ORIGIN ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

async function proxyMissionControl(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  if (!env.SPORTS_API) {
    return Response.json(
      { error: "Sports mission control service binding is not configured" },
      { status: 502 },
    );
  }
  if (!env.SPORTS_TELEMETRY_TOKEN) {
    return Response.json(
      { error: "Sports telemetry authorization is not configured" },
      { status: 502 },
    );
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = new URL(
    `${incomingUrl.pathname}${incomingUrl.search}`,
    "https://sports.internal",
  );
  const headers = new Headers({
    Accept: "application/json",
    Authorization: `Bearer ${env.SPORTS_TELEMETRY_TOKEN}`,
  });
  const upstream = await env.SPORTS_API.fetch(
    new Request(targetUrl.toString(), { method: "GET", headers, redirect: "manual" }),
  );
  // Portal also returns staff activity, model diagnostics and internal headers.
  // Project only the public preview fields, including on upstream failures.
  const payload = upstream.ok ? await upstream.json<Record<string, unknown>>().catch(() => null) : null;
  // The isolated staging reader also supports a source-only handshake.
  // Only the registered public marker is valid; never echo arbitrary labels.
  const staging = env.ENVIRONMENT === "staging";
  if (staging && payload?.source === "local-sports" && Object.keys(payload).length === 1)
    return Response.json({ source: payload.source });

  const health = payload?.systemHealth;
  if (health !== "healthy" && health !== "degraded" && health !== "critical")
    return Response.json({ error: "Sports preview unavailable" }, { status: 502 });
  if (staging) {
    const catalog = payload?.catalog;
    const telemetry = payload?.v2Telemetry;
    const teams = catalog && typeof catalog === "object" && "teams" in catalog ? catalog.teams : null;
    const leaderboard = telemetry && typeof telemetry === "object" && "leaderboard" in telemetry
      ? telemetry.leaderboard : null;
    // An empty board is observable, but entries are private. Never turn
    // withheld or missing results into an apparent zero.
    return Response.json({
      systemHealth: health,
      ...(typeof teams === "number" && Number.isSafeInteger(teams) && teams >= 0 ? { catalog: { teams } } : {}),
      ...(Array.isArray(leaderboard) && leaderboard.length === 0 ? { v2Telemetry: { leaderboard: [] } } : {}),
    });
  }
  return Response.json({ systemHealth: health });
}

// The local migrations are installed as one batch. Refuse partial installation.
async function pilotInstalled(env: Env) {
  const count = await env.DB.prepare(`SELECT count(*) AS n FROM sqlite_master
    WHERE type='table' AND name IN ('marketplace_attempts','marketplace_manifests')`).first<number>("n");
  if (count === 0) return false;
  if (count !== 2) throw new Error("Incomplete Marketplace pilot");
  return true;
}

async function scheduledPayments(env: Env) {
  if (await pilotInstalled(env)) await recoverAttempts(env);
  else await reconcilePayments(env);
}

export default {
  async scheduled(
    _event: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ) {
    if (env.MARKETPLACE_DOMAIN || env.MARKETPLACE_DB) return; // No independent settlement authority yet.
    ctx.waitUntil(scheduledPayments(env));
  },
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const configuredOrigins = allowedOrigins(env);
    const corsConfig = {
      allowedOrigins: configuredOrigins,
      allowedMethods: "GET, POST, OPTIONS",
      allowedHeaders: "Content-Type, Idempotency-Key",
    };
    const headers = new Headers({
      "Cache-Control": "no-store",
      Vary: "Origin",
      "X-Content-Type-Options": "nosniff",
    });
    buildCorsHeaders(request, corsConfig).forEach((value, key) => headers.set(key, value));

    if (
      (origin && !resolveAllowedOrigin(request, configuredOrigins)) ||
      (request.method === "POST" && !origin)
    ) {
      return Response.json(
        { error: "Origin not allowed. Add this exact Pages origin to MARKETPLACE_ORIGIN." },
        { status: 403, headers },
      );
    }
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (!url.pathname.startsWith("/api/"))
      return Response.json({ error: "Not found" }, { status: 404, headers });
    try {
      if (env.MARKETPLACE_DOMAIN || env.MARKETPLACE_DB) {
        if (env.MARKETPLACE_CONTROL_KEY) return Response.json({ error: "Invalid customer domain" }, { status: 503, headers });
        const db = await customerStore(env);
        if (!db) return Response.json({ error: "Marketplace database unavailable" }, { status: 503, headers });
        env = { ...env, DB: db };
      }
      let response: Response;
      const checkout = request.method === "POST" && /^\/api\/orders\/[a-f0-9-]{36}\/checkout$/.test(url.pathname);
      const grant = request.method === "POST" && ["/api/downloads", "/api/downloads/grant"].includes(url.pathname);
      const resolve = url.pathname === "/api/downloads/resolve";
      const purchase = request.method === "POST" && ["/api/offers/review", "/api/orders"].includes(url.pathname);
      if ((purchase || grant || resolve || checkout) && await pilotInstalled(env)) {
        if (env.ENVIRONMENT !== "staging") return Response.json({ error: "Pilot unavailable" }, { status: 503, headers });
        if (purchase) response = await marketplaceApi(request, env);
        else if (checkout) response = await marketplaceApi(request, guardedCheckout(env));
        else if (resolve && request.method !== "GET") response = new Response(null, { status: 405 });
        else response = await pinnedDownload(request, env, resolve);
      } else if (url.pathname === "/api/sports/mission-control") {
        response = await proxyMissionControl(request, env);
      } else if (url.pathname === "/api/wardrobe/checkout") {
        response = await handleWardrobeCheckout(request, env);
      } else if (url.pathname === "/api/downloads/resolve") {
        response = await resolveMarketplaceDownloadGrant(request, env);
      } else if (
        url.pathname === "/api/downloads" &&
        request.method === "POST" &&
        env.DOWNLOADS_SECRET
      ) {
        response = await grantFromRequest(request, env);
      } else if (url.pathname === "/api/downloads/grant" && request.method === "POST") {
        response = await grantFromRequest(request, env);
      } else {
        response = await chessReviews(request, env) ?? await storefront(request, env) ?? await sellerApi(request, env) ?? await marketplaceApi(request, env);
      }
      headers.forEach((value, key) => response.headers.set(key, value));
      return response;
    } catch (error) {
      const malformed =
        error instanceof SyntaxError ||
        (error instanceof Error && ["Expected a JSON object", "Request is too large"].includes(error.message));
      return Response.json(
        { error: malformed ? "Invalid request body" : "Marketplace service is temporarily unavailable" },
        { status: malformed ? 400 : 503, headers },
      );
    }
  },
} satisfies ExportedHandler<Env>;
