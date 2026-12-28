import { paperApi } from "./routes/sports-paper.js";
import { privateProductIds } from "./factory-authority.js";
import { commandPath, missionControl } from "./mission-control";
import { evidencePath, financialEvidence } from "./financial-evidence";
import { sportsReview } from "./routes/sports-review.js";
import { allowsUnboundFixture } from "./session-write.js";
import { runScheduledSportsJob } from "./scheduled.js";
import { runLeagueIngestion, scheduledRoute } from "./sports-ingestion.js";
import { captureIntelligence } from "./universe-api.js";
import { reconcileCompensation } from "./execution.js";
import { oversight, oversightPath } from "./marketplace-oversight";
import { protectPortal, auditAccess, staffStillConfigured } from "./access.js";
import { auditSecurityDenial } from "./security-audit.js";
import { escalationPolicies } from "../../../services/security/escalation-policies.js";
import { D1EscalationRepository } from "../../../services/security/d1-escalation-repository.js";
import { runEscalationWorker } from "../../../services/security/escalation-worker.js";
import kernel from "./kernel.js";
import { routeApi } from "./routes/api.js";
import { recoverProjects } from "./project-orchestration.js";
import { recoverResearchExecutions } from "./research-execution.js";
import { recoverResearchStartups } from "./research-startup.js";
import { withEmbeddedResearchSource } from "./embedded-research-source.js";
import { withEmbeddedProjectICV } from "./embedded-project-icv.js";
import { staffAuthApi } from "./routes/staff-auth.js";
import { isGatewayPath } from "../../../services/api-gateway/src/index.js";
import { gatewayApi } from "./gateway.js";
import { telemetryStatsApi } from "./routes/telemetry.js";
import { bemaxApi, compatibilityApi } from "./bemax.js";
import { bemaxConsoleApi } from "./routes/bemax-console.js";
import { createEdgeRuntime } from "./runtime.js";
import { streamTokenApi } from "./stream.js";
import type { Env } from "./types.js";
export { ProductFactoryActor } from "./factory.js";
export { MicrokernelProcessActor } from "./kernel.js";
export { InstantSpaceDurableObject } from "./InstantSpaceDurableObject.js";
export { ExaSearchQuota } from "./exa-web-gateway.js";
export { WebDomainReader } from "./bemax/web/domain-reader.js";
export { ResearchReaderQuota } from "./research-reader-quota.js";

async function withAuthorizationCode(request: Request, response: Response): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (![401, 403].includes(response.status) || !/^\/api(?:\/|$)/.test(path)) return response;
  const body = await response.clone().json().catch(() => ({})) as { error?: unknown; code?: unknown; correlationId?: unknown };
  const message = typeof body.error === "string" ? body.error : "Access denied";
  const runtimePath = /^\/api\/(?:assignments|results|runtime\/(?:assignments|workflows))(?:\/|$)/.test(path) || /^\/api\/workflows\/[^/]+\/(?:resolve|complete)$/.test(path);
  const code = response.status === 401 && typeof body.code === "string" && /^AUTH_00[1-4]$/.test(body.code) ? body.code : response.status === 401 ? "AUTH_001" : /^\/api\/workflows\/requeue\//.test(path) ? "AUTHZ_003" : runtimePath ? "AUTHZ_001" : /^\/api\/(?:staff|admin|roles|policies|security|governor|integrations|providers|api-keys|keys|audit|approvals|deployments|icvs|registry|actions|projects|catalog|variables|assignments|results|simulations|runs|sessions|workflows|batches|products)(?:\/|$)/.test(path) ? "AUTHZ_002" : "AUTHZ_001";
  return Response.json({ ...body, code, message, correlationId: typeof body.correlationId === "string" ? body.correlationId : crypto.randomUUID() }, { status: response.status, headers: response.headers });
}

export default {
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    const route = scheduledRoute(_event.cron, env);
    if (route === "NFL" || route === "NBA") {
      ctx.waitUntil(runLeagueIngestion(route, _event.cron, _event.scheduledTime, env).then(result => {
        if (result.status === "failed" || result.status === "lease-lost") console.error("MAX-SPORTS scheduled ingestion", { league: route, status: result.status });
      }).catch(() => console.error("MAX-SPORTS scheduled ingestion failed", { league: route })));
      return;
    }
    if (route !== "portal") {
      console.error("Scheduled trigger ignored", { reason: route });
      return;
    }
    env = withEmbeddedProjectICV(withEmbeddedResearchSource(env), ctx);
    ctx.waitUntil(env.DB.batch([
      env.DB.prepare("DELETE FROM staff_login_attempts WHERE created_at<?").bind(Date.now() - 86400000),
      env.DB.prepare("UPDATE staff_refresh_rotations SET encrypted_response='' WHERE encrypted_response!='' AND token_hash IN (SELECT token_hash FROM staff_refresh_tokens WHERE expires_at<=?)").bind(Date.now()),
    ]).catch(() => console.error("Staff session cleanup failed")));
    if ((env.ENV?.toLowerCase() !== "production" && env.ENVIRONMENT?.toLowerCase() !== "production") || env.RESEARCH_RUNTIME_ENABLED === "true") {
      ctx.waitUntil(recoverResearchExecutions(env.DB, env.RESEARCH_SOURCE, !allowsUnboundFixture(env), actor => staffStillConfigured(actor,"Governor",new Request(allowsUnboundFixture(env) ? "http://localhost/" : "https://portal.internal/"),env)).catch(() => console.error("Research runtime recovery failed")));
      ctx.waitUntil(recoverResearchStartups(env).catch(() => console.error("Research startup recovery failed")));
    }
    if ((env.ENV?.toLowerCase() !== "production" && env.ENVIRONMENT?.toLowerCase() !== "production") || env.PROJECT_ORCHESTRATION_ENABLED === "true")
      ctx.waitUntil(recoverProjects(env).catch(() => console.error("Project recovery failed")));
    ctx.waitUntil(captureIntelligence(env));
    ctx.waitUntil(reconcileCompensation(env));
    if (Object.keys(escalationPolicies).length > 0) ctx.waitUntil(runEscalationWorker(new D1EscalationRepository(env.DB), escalationPolicies)
      .then((result) => { if (result.errors) console.error("Some security escalations failed", { count: result.errors }); }));
    ctx.waitUntil(runScheduledSportsJob(_event.cron, env, { leagues: ["MLB", "NHL"] }).then((result) => {
      if (result.errors.length) console.error("MAX-SPORTS scheduled ingestion/settlement errors", result);
    }).catch((error) => console.error("MAX-SPORTS scheduled job failed", error)));
    ctx.waitUntil((async () => {
      if (!env.FACTORY_ACTOR) return;
      const ideas = await env.DB.prepare(
        `SELECT p.id FROM products p WHERE (p.stage IN ('Idea','Discovery','Validation') OR
        (p.stage='Build' AND EXISTS (SELECT 1 FROM factory_runs r WHERE r.product_id=p.id AND r.status IN ('running','blocked'))))
        AND p.id NOT IN (?,?) AND length(trim(p.description)) >= 20 AND length(trim(p.name)) >= 2
        AND NOT EXISTS (SELECT 1 FROM workflow_events e WHERE e.product_id=p.id)
        ORDER BY p.updated_at,p.id LIMIT 50`,
      ).bind(...privateProductIds).all<{ id: string }>();
      await Promise.all(ideas.results.map(async ({ id }) => {
        const response = await env.FACTORY_ACTOR!.get(env.FACTORY_ACTOR!.idFromName(id))
          .fetch("https://factory.internal/run", { method: "POST", body: JSON.stringify({ productId: id }) });
        if (!response.ok) throw new Error(`ICVS reconciliation failed: ${response.status}`);
      }));
    })());
  },
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    env = withEmbeddedProjectICV(withEmbeddedResearchSource(env), ctx);
    const path = new URL(request.url).pathname;
    const origin = request.headers.get("Origin");
    const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").map((value) => value.trim());
    const headers = new Headers({ Vary: "Origin", "Cache-Control": "no-store" });
    if (origin && allowed.includes(origin)) {
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
      headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, Idempotency-Key");
      headers.set("Access-Control-Expose-Headers", "Idempotency-Replayed");
    }
    if (origin && !allowed.includes(origin)) return Response.json({ error: "Origin not allowed" }, { status: 403, headers });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const staffAuth = await staffAuthApi(request, env);
    if (staffAuth) { headers.forEach((value, key) => staffAuth.headers.set(key, value)); return staffAuth; }
    if (path === "/api/space/ws" && env.MARKETPLACE_DOMAIN)
      return Response.json({error:"Upgrade unavailable in independent mode"},{status:403,headers});
    if (path === "/api/space/ws") {
      if (request.method !== "GET") return new Response("Method not allowed", { status: 405, headers });
      if (!env.INSTANT_SPACE) return Response.json({ error: "Spatial sync unavailable" }, { status: 503, headers });
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("Expected Upgrade: websocket", { status: 426, headers });
      const objectId = env.INSTANT_SPACE.idFromName("portal-os1-spatial-space");
      return env.INSTANT_SPACE.get(objectId).fetch(request);
    }
    if ((path === "/healthz" || path === "/health") && request.method === "GET") {
      const runtime = createEdgeRuntime(env);
      return Response.json({ status: runtime.adapters.list().every((adapter) => adapter.state === "CONNECTED") ? "CONNECTED" : "DEGRADED", substrate: "Portal-OS1 Edge Runtime", identityAnchor: "bba28add4f99bd9aae158f173168145d", adapters: runtime.adapters.list().map(({ kind, id, state, identityAnchor }) => ({ kind, id, state, identityAnchor })), simulation: { id: "portal-edge-health", version: "1.0.0", stepMs: 1000, replay: runtime.simulation.verifyReplay() } }, { headers });
    }
    try {
      const access = await protectPortal(request, env);
      if (access instanceof Response) {
        ctx.waitUntil(auditAccess(env, request, null, access.status));
        const denial = await withAuthorizationCode(request, access);
        const denialBody = await denial.clone().json().catch(() => ({})) as { correlationId?: string; code?: string };
        ctx.waitUntil(auditSecurityDenial(env, request, access.status, denialBody.correlationId, denialBody.code).catch(() => console.error("Security audit write failed")));
        headers.forEach((value, key) => denial.headers.set(key, value));
        return denial;
      }
      if (env.MARKETPLACE_DOMAIN && path === oversightPath) {
        const result=await oversight(request,env,access);
        headers.forEach((value,key)=>result.headers.set(key,value));
        result.headers.set("Cache-Control","no-store");
        return result;
      }
      if (env.MARKETPLACE_DOMAIN && access.role !== "Governor" && path !== "/api/session") {
        await auditAccess(env, request, access, 403);
        return Response.json({error:"Independent Portal compartment required"},{status:403,headers});
      }
      if (env.MARKETPLACE_DOMAIN && path.startsWith("/api/marketplace/") && path !== "/api/marketplace/operations") {
        ctx.waitUntil(auditAccess(env, request, access, 503));
        return Response.json({ error: "Independent staff operation requires a scoped interface" }, { status: 503, headers });
      }
      if (path === commandPath && env.ENVIRONMENT === "local-evidence") return missionControl(request, env);
      if (path === evidencePath && env.ENVIRONMENT === "local-evidence") return financialEvidence(request, env);
      if (path === "/api/sports/paper") {
        const response = await paperApi(request, env.DB, access);
        headers.forEach((value, key) => response.headers.set(key, value));
        ctx.waitUntil(auditAccess(env, request, access, response.status));
        return response;
      }
      if (path.startsWith("/api/sports/research/")) {
        const response = await sportsReview(request, env.DB, access, env.SPORTS_TWIN_LIBRARY);
        headers.forEach((value, key) => response.headers.set(key, value));
        return response;
      }
      if (isGatewayPath(path) && !(path === "/api/sports/games" && request.method === "GET")) {
        const response = await gatewayApi(request, env);
        headers.forEach((value, key) => response.headers.set(key, value));
        if (request.method !== "GET") ctx.waitUntil(auditAccess(env, request, access, response.status));
        if (response.status === 401 || response.status === 403) ctx.waitUntil(auditSecurityDenial(env, request, response.status).catch(() => console.error("Security audit write failed")));
        return response;
      }
      const telemetry = await telemetryStatsApi(request, env);
      if (telemetry) {
        ctx.waitUntil(auditAccess(env, request, access, telemetry.status));
        if (telemetry.status === 401 || telemetry.status === 403) ctx.waitUntil(auditSecurityDenial(env, request, telemetry.status).catch(() => console.error("Security audit write failed")));
        headers.forEach((value, key) => telemetry.headers.set(key, value));
        return telemetry;
      }
      if (path === "/api/stream/token") {
        if (request.method !== "GET") { const response = Response.json({ error: "Method not allowed" }, { status: 405, headers }); ctx.waitUntil(auditAccess(env, request, access, response.status)); return response; }
        if (access.role === "Automation") { const response = Response.json({ error: "Staff sign-in required" }, { status: 403, headers }); ctx.waitUntil(auditAccess(env, request, null, response.status)); ctx.waitUntil(auditSecurityDenial(env, request, response.status).catch(() => console.error("Security audit write failed"))); return response; }
        const response = await streamTokenApi(env); headers.forEach((value, key) => response.headers.set(key, value)); ctx.waitUntil(auditAccess(env, request, access, response.status)); return response;
      }
      if (path === "/sim/tick" && request.method === "POST") {
        const declaredLength = Number(request.headers.get("Content-Length") ?? 0);
        if (declaredLength > 65_536) return Response.json({ success: false, error: "Payload too large" }, { status: 413, headers });
        const body: unknown = await request.json();
        if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ success: false, error: "Expected a JSON object state" }, { status: 400, headers });
        const tick = createEdgeRuntime(env).simulation.executeTick(body as Record<string, unknown>); ctx.waitUntil(auditAccess(env, request, access, 200)); return Response.json({ success: true, tick }, { headers });
      }
      if (path === "/sim/provenance" && request.method === "GET") return Response.json({ provenance: createEdgeRuntime(env).simulation.getReplayProvenance() }, { headers });
      const bemaxConsole = path.startsWith("/api/bemax") ? await bemaxConsoleApi(request, env) : null;
      const compat = bemaxConsole ?? (path.startsWith("/api/bemax") || path.startsWith("/api/providers") || path.startsWith("/api/governor") || path.startsWith("/api/uss") ? await compatibilityApi(request, env) : null);
      const upstream = path === "/api/session" ? Response.json(access) : compat ?? (path.startsWith("/api/bemax") ? (await bemaxApi(request, env)) ?? (await routeApi(request, env, ctx)) : !path.startsWith("/api/") || path.startsWith("/api/kernel/") ? await kernel.fetch(request, env, ctx) : await routeApi(request, env, ctx));
      if (request.method !== "GET") ctx.waitUntil(auditAccess(env, request, access, upstream.status));
      if (upstream.status === 401 || upstream.status === 403) ctx.waitUntil(auditSecurityDenial(env, request, upstream.status).catch(() => console.error("Security audit write failed")));
      const enriched = await withAuthorizationCode(request, upstream); const response = new Response(enriched.body, enriched); response.headers.delete("Access-Control-Allow-Origin"); headers.forEach((value, key) => response.headers.set(key, value)); return response;
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      console.error("[portal-os1] worker request failure", { method: request.method, url: request.url, bindingNames: Object.keys(env ?? {}), message: err.message, stack: err.stack ?? "", sql: typeof (error as any)?.cause === "object" && "sql" in ((error as any).cause ?? {}) ? String((error as any).cause.sql) : undefined });
      return Response.json({ error: "Portal data is unavailable" }, { status: 500, headers });
    }
  },
} satisfies ExportedHandler<Env>;
