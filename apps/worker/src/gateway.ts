import { recoverHostCheckpoint } from "../../../services/api-gateway/src/services/host-checkpoint.js";
import { scopedKernelReads } from "../../../services/api-gateway/src/services/kernel.js";
import { scopedProvenanceReads } from "../../../services/api-gateway/src/services/provenance.js";
import { GatewayError } from "../../../services/api-gateway/src/routes/shared.js";
import type { Kernel } from "../../../max-core/runtime/index.js";
import type { ProvenanceRecorder } from "../../../max-core/provenance/ProvenanceRecorder.js";
import { gateway } from "../../../services/api-gateway/src/index.js";
import type { GatewayServices } from "../../../services/api-gateway/src/index.js";
import { createSportsMatch } from "./icvs/sports/index.js";
import { operationalApi } from "./operations.js";
import { bemaxConsoleApi } from "./routes/bemax-console.js";
import { staffIdentity } from "./access.js";
import { universeApi } from "./universe-api.js";
import type { Env } from "./types.js";

function asGet(request: Request, path: string): Request {
  const url = new URL(request.url);
  url.pathname = path;
  url.search = "";
  return new Request(url, { method: "GET", headers: request.headers });
}

/** Trusted host metadata, never selected by request headers or query parameters. */
type ProjectHost = {
  ownerId: string;
  sessionId: string;
  projectId: string;
  icvId: string;
  kernel: Kernel;
  recorder: ProvenanceRecorder;
};

type HostIdentity = Omit<ProjectHost, "kernel" | "recorder">;
function hostAuthority(request: Request, env: Env, { ownerId, sessionId, projectId, icvId }: HostIdentity) {
  return async () => {
    const identity = await staffIdentity(request, env);
    if (!sessionId || identity?.role !== "Governor" || identity.id !== ownerId || identity.sessionId !== sessionId)
      throw new GatewayError(404, "Resource not found");
    // Recheck the issuing session and current project membership together on every read.
    const allowed = await env.DB.prepare(`SELECT 1 FROM orchestration_projects p
      JOIN staff_sessions u ON u.id=p.session_id AND u.user_id=p.actor
      JOIN orchestration_steps s ON s.project_id=p.id
      JOIN workflows w ON w.workflow_id=s.workflow_id AND w.created_by=p.actor AND w.correlation_id=p.correlation_id
      LEFT JOIN icv_assignments a ON a.id=s.assignment_id
      JOIN icv_registry i ON i.id=s.icv_id AND i.role=s.capability
      JOIN capability_registry c ON c.capability_name=s.capability AND c.default_icv_id=i.id
      WHERE p.id=? AND p.actor=? AND p.session_id=? AND p.status!='cancelled'
        AND u.role='Governor' AND u.revoked_at IS NULL AND u.expires_at>?
        AND i.id=? AND i.status='active'
        AND ((s.status='pending' AND s.attempts=0 AND a.id IS NULL) OR
          (a.icv_id=s.icv_id AND a.workflow_id=w.workflow_id AND a.assigned_by=p.actor)) LIMIT 1`)
      .bind(projectId, ownerId, sessionId, Date.now(), icvId).first();
    if (!allowed) throw new GatewayError(404, "Resource not found");
  };
}

// Internal host composition only. Never take scope or the witnessed receipt from route parameters.
export async function recoveredGatewayServices<T>(request: Request, env: Env, identity: HostIdentity,
  storage: Parameters<typeof recoverHostCheckpoint>[0], receipt: string,
  factories: Parameters<typeof recoverHostCheckpoint>[3], replay: Parameters<typeof recoverHostCheckpoint<T>>[4]) {
  const scope = { ...identity };
  const restored = await recoverHostCheckpoint(storage, scope, receipt, factories, replay, hostAuthority(request, env, scope));
  return gatewayServices(request, env, { ...scope, ...restored });
}

function hostReads(request: Request, env: Env, host: ProjectHost) {
  const { kernel, recorder, projectId, icvId } = host;
  const authorize = hostAuthority(request, env, host);
  return {
    ...scopedKernelReads(kernel, icvId, authorize),
    ...scopedProvenanceReads(recorder, projectId, icvId, authorize),
  };
}

/** Resolve gateway calls using the existing Worker data and access boundary. */
export function gatewayServices(request: Request, env: Env, host?: ProjectHost): GatewayServices {
  const existing = async (path: string, route: typeof operationalApi): Promise<Response> =>
    (await route(asGet(request, path), env)) ?? Response.json({ error: "Service unavailable" }, { status: 503 });
  return {
    ...(host ? hostReads(request, env, host) : {}),
    createSportsMatch,
    knowledge: {
      async search() {
        const url = new URL(request.url);
        url.pathname = "/api/bemax/memory";
        return (await bemaxConsoleApi(new Request(url, { method: "GET", headers: request.headers }), env)) ??
          Response.json({ error: "Knowledge search unavailable" }, { status: 503 });
      },
      async sources() {
        const identity = await staffIdentity(request, env);
        if (!identity) return Response.json({ error: "Staff sign-in required" }, { status: 401 });
        const rows = (await env.DB.prepare(
          "SELECT id,label,created_at AS createdAt FROM bemax_memory_nodes WHERE owner_id = ? AND type = 'evidence' ORDER BY created_at DESC,id DESC LIMIT 101",
        ).bind(identity.id).all()).results;
        return Response.json({ items: rows.slice(0, 100), hasMore: rows.length > 100 }, { headers: { "Cache-Control": "no-store" } });
      },
    },
    domains: {
      async list() {
        const response = await existing("/api/divisions", operationalApi);
        if (!response.ok) throw new Error("Divisions unavailable");
        return response.json();
      },
      async get(id) {
        const row = await env.DB.prepare("SELECT id,name,color FROM divisions WHERE id = ?")
          .bind(id.toLowerCase()).first();
        return row ?? null;
      },
    },
    runtime: {
      status: () => existing("/api/runtime", operationalApi),
      health: () => existing("/api/system-health", operationalApi),
    },
    architect: {
      topology: () => existing("/api/manifold", universeApi),
    },
  };
}

export async function gatewayApi(request: Request, env: Env): Promise<Response> {
  return gateway.fetch(request, { services: gatewayServices(request, env) });
}
