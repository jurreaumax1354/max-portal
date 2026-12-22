import type { Env } from "./types";
import { verifyStaffJwt } from "./staff-jwt.js";

export type StaffRole = "Governor" | "Admin" | "Operator" | "Read Only";
export interface StaffIdentity {
  id: string;
  role: StaffRole;
  sessionId?: string;
}
interface AutomationIdentity {
  id: string;
  role: "Automation";
}
const roles: StaffRole[] = ["Governor", "Admin", "Operator", "Read Only"];
const DEV_BYPASS_TOKEN = "dev-bypass";
const BOOTSTRAP_TOKENS = [
  { id: "governor", role: "Governor" as const, token: "portal-os1-governor" },
  { id: "admin", role: "Admin" as const, token: "portal-os1-admin" },
  { id: "operator", role: "Operator" as const, token: "portal-os1-operator" },
  { id: "readonly", role: "Read Only" as const, token: "portal-os1-readonly" },
];

function isLocalDevelopmentRequest(request: Request): boolean {
  const hostname = new URL(request.url).hostname;
  return ["localhost", "127.0.0.1", "::1"].includes(hostname);
}

export async function sha256(value: string): Promise<string> {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}
function equal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function active(entry:{revoked?:boolean;until?:number}) {
  return (entry.revoked===undefined || entry.revoked===false) &&
    (entry.until===undefined || (Number.isSafeInteger(entry.until)&&entry.until>Date.now()));
}
async function bootstrapStaffIdentity(token: string): Promise<StaffIdentity | null> {
  const digest = await sha256(token);
  for (const entry of BOOTSTRAP_TOKENS) {
    if (equal(digest, await sha256(entry.token))) {
      return { id: entry.id, role: entry.role };
    }
  }
  return null;
}

export async function staffCredentialIdentity(
  request: Request,
  env: Env,
): Promise<StaffIdentity | null> {
  const header = request.headers.get("Authorization") ?? "";
  if (!header.startsWith("Bearer ") || header.length > 4096) return null;
  const token = header.slice(7);
  // Repository bootstrap credentials are public and must never authenticate remotely.
  const allowBootstrap = env.ENVIRONMENT !== "staging" && env.ENVIRONMENT !== "local-evidence" && isLocalDevelopmentRequest(request) && env.ENV?.toLowerCase() !== "production" && env.ENVIRONMENT?.toLowerCase() !== "production";
  const isBootstrap = BOOTSTRAP_TOKENS.some((entry) => token === entry.token);
  if (isBootstrap && !allowBootstrap) return null;

  if (
    token === DEV_BYPASS_TOKEN &&
    allowBootstrap &&
    !env.GOVERNOR_API_TOKEN &&
    !env.STAFF_CREDENTIALS
  ) {
    return { id: "dev-bypass", role: "Governor" };
  }

  const digest = await sha256(token);
  if (
    env.GOVERNOR_API_TOKEN &&
    equal(digest, await sha256(env.GOVERNOR_API_TOKEN))
  )
    return { id: "governor", role: "Governor" };

  if (!env.STAFF_CREDENTIALS) {
    return allowBootstrap ? bootstrapStaffIdentity(token) : null;
  }

  let configured: unknown;
  try {
    configured = JSON.parse(env.STAFF_CREDENTIALS);
  } catch {
    return allowBootstrap ? bootstrapStaffIdentity(token) : null;
  }
  if (!Array.isArray(configured) || configured.length > 100) return allowBootstrap ? bootstrapStaffIdentity(token) : null;
  for (const entry of configured) {
    if (
      entry &&
      typeof entry.id === "string" &&
      entry.id.length > 0 && entry.id.length <= 120 && active(entry) &&
      roles.includes(entry.role) &&
      typeof entry.tokenSha256 === "string" &&
      /^[a-f0-9]{64}$/.test(entry.tokenSha256) &&
      equal(digest, entry.tokenSha256)
    )
      return { id: entry.id, role: entry.role };
  }
  return allowBootstrap ? bootstrapStaffIdentity(token) : null;
}
/** Existing opaque staff credentials remain valid; issued JWTs additionally require a live D1 session. */
export async function staffIdentity(request: Request, env: Env): Promise<StaffIdentity | null> {
  const credential = await staffCredentialIdentity(request, env);
  if (credential) return credential;
  const header = request.headers.get("Authorization") ?? "";
  if (!header.startsWith("Bearer ") || header.length > 4096 || header.slice(7).split(".").length !== 3) return null;
  const verified = await verifyStaffJwt(header.slice(7), env);
  if (verified.error || !staffStillConfigured(verified.claims.userId, verified.claims.role, request, env)) return null;
  return { id: verified.claims.userId, role: verified.claims.role, sessionId: verified.claims.sessionId };
}
export function staffStillConfigured(id: string, role: StaffRole, request: Request, env: Env): boolean {
  if (id === "governor" && role === "Governor" && !!env.GOVERNOR_API_TOKEN) return true;
  try {
    const configured: unknown = JSON.parse(env.STAFF_CREDENTIALS ?? "[]");
    if (Array.isArray(configured) && configured.length <= 100 && configured.some((entry) => entry && active(entry) && entry.id === id && entry.role === role && typeof entry.tokenSha256 === "string" && /^[a-f0-9]{64}$/.test(entry.tokenSha256))) return true;
  } catch { /* Invalid configuration does not authorize a session. */ }
  const local = env.ENVIRONMENT !== "staging" && env.ENVIRONMENT !== "local-evidence" && isLocalDevelopmentRequest(request) && env.ENV?.toLowerCase() !== "production" && env.ENVIRONMENT?.toLowerCase() !== "production";
  return local && ((id === "dev-bypass" && role === "Governor" && !env.GOVERNOR_API_TOKEN && !env.STAFF_CREDENTIALS) || BOOTSTRAP_TOKENS.some((entry) => entry.id === id && entry.role === role));
}
export async function protectPortal(
  request: Request,
  env: Env,
): Promise<StaffIdentity | AutomationIdentity | Response> {
  const hasDirectBootstrap = Boolean(
    env.GOVERNOR_API_TOKEN || env.STAFF_CREDENTIALS || env.AUTOMATION_CREDENTIALS,
  );
  if (!hasDirectBootstrap) {
    const identity = await staffIdentity(request, env);
    if (identity) return identity;
  }

  const identity = await staffIdentity(request, env);
  if (!identity && env.AUTOMATION_CREDENTIALS) {
    let configured: unknown;
    try {
      configured = JSON.parse(env.AUTOMATION_CREDENTIALS);
    } catch {
      configured = [];
    }
    const header = request.headers.get("Authorization") ?? "";
    if (
      Array.isArray(configured) &&
      configured.length <= 100 &&
      header.startsWith("Bearer ") &&
      header.length <= 4096
    ) {
      const digest = await sha256(header.slice(7));
      for (const entry of configured) {
        if (
          entry &&
          typeof entry.id === "string" &&
          entry.id.length > 0 &&
          entry.id.length <= 120 &&
          typeof entry.tokenSha256 === "string" &&
          /^[a-f0-9]{64}$/.test(entry.tokenSha256) &&
          equal(digest, entry.tokenSha256)
        ) {
          const path = new URL(request.url).pathname;
          if (env.MARKETPLACE_DOMAIN && path === "/api/marketplace/operations" &&
              entry.id === "BEEMAX" && entry.revoked === false &&
              Number.isSafeInteger(entry.until) && entry.until > Date.now() &&
              Array.isArray(entry.scopes) && entry.scopes.includes("marketplace:delegated"))
            return { id: entry.id, role: "Automation" };
          if(env.MARKETPLACE_DOMAIN && entry.id==="BEEMAX") return Response.json({error:"Delegation required"},{status:403});
          const scope =
            path === "/api/twin/telemetry"
              ? "telemetry:write"
              : path === "/api/twin/relationships" ||
                  /^\/api\/twin\/relationships\/[^/]+\/retire$/.test(path)
                ? "relationships:write"
                : null;
          if (
            request.method === "POST" &&
            scope &&
            Array.isArray(entry.scopes) &&
            entry.scopes.includes(scope)
          )
            return { id: entry.id, role: "Automation" };
          return Response.json(
            { error: "Automation scope does not permit this request" },
            { status: 403 },
          );
        }
      }
    }
  }
  if (!identity) {
    const header = request.headers.get("Authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    let code = token ? "AUTH_002" : "AUTH_001";
    if (token && token.split(".").length === 3) {
      const verified = await verifyStaffJwt(token, env);
      code = verified.error ?? "AUTH_004";
    }
    return Response.json({ error: "Staff sign-in required", code, message: "Staff sign-in required", correlationId: crypto.randomUUID() }, { status: 401 });
  }
  const path = new URL(request.url).pathname;
  if (env.MARKETPLACE_DOMAIN && path === "/api/marketplace/operations") return identity;
  const governorOnly =
    request.method !== "GET" || ["/api/decisions"].includes(path);
  if (governorOnly && identity.role !== "Governor")
    return Response.json(
      { error: "Governor permission required" },
      { status: 403 },
    );
  return identity;
}
export async function auditAccess(
  env: Env,
  request: Request,
  identity: StaffIdentity | AutomationIdentity | null,
  status: number,
) {
  await env.DB.prepare(
    "INSERT INTO access_audit(id,actor,action,resource,status) VALUES (?,?,?,?,?)",
  )
    .bind(
      crypto.randomUUID(),
      identity?.id ?? "anonymous",
      request.method,
      new URL(request.url).pathname,
      status,
    )
    .run();
}
