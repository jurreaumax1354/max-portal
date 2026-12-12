import { sha256, staffCredentialIdentity, staffStillConfigured, type StaffRole } from "../access.js";
import { readObject } from "../customer-auth.js";
import { jwtKey, signStaffJwt, verifySignedStaffJwt, verifyStaffJwt } from "../staff-jwt.js";
import type { Env } from "../types.js";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const encoder = new TextEncoder();
const sessionLifetime = 30 * 86400000;
const refreshLifetime = 7 * 86400000;
const keyValid = (key: string | null): key is string => key !== null && /^[\x21-\x7e]{8,255}$/.test(key);
const sessionIdValid = (id: unknown): id is string => typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id);
const randomRefresh = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (value: string) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
async function cipherKey(env: Env): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(`portal-os1-refresh-replay:${env.STAFF_JWT_SECRET}`));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function seal(env: Env, value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cipherKey(env), encoder.encode(JSON.stringify(value)));
  return `${b64(iv)}.${b64(new Uint8Array(encrypted))}`;
}
async function unseal(env: Env, value: string): Promise<Record<string, unknown>> {
  const [iv, ciphertext] = value.split(".");
  if (!iv || !ciphertext || value.length > 16384) throw new Error("Invalid replay record");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await cipherKey(env), unb64(ciphertext));
  return JSON.parse(new TextDecoder().decode(plain)) as Record<string, unknown>;
}
async function failure(env: Env, code: string, message: string, status: number, actor?: string | null): Promise<Response> {
  const correlationId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO security_audit(id,event_type,actor,role,resource,details,created_at) VALUES(?,?,?,?,?,?,?)")
    .bind(crypto.randomUUID(), "auth_failure", actor ?? null, null, "staff.session", JSON.stringify({ code, correlationId }), new Date().toISOString()).run();
  return json({ error: message, code, message, correlationId }, status);
}
const messages: Record<string, string> = { AUTH_001: "Staff sign-in required", AUTH_002: "Invalid token", AUTH_003: "Token expired", AUTH_004: "Session revoked", AUTH_005: "Refresh token reuse detected" };
const authFailure = (env: Env, code: string, actor?: string | null) => failure(env, code, messages[code] ?? "Authentication failed", 401, actor);
type RefreshRow = { token_hash: string; session_id: string; expires_at: number; used_at: number | null; user_id: string; role: StaffRole; session_expires: number; revoked_at: number | null };
type Rotation = { token_hash: string; encrypted_response: string };
async function tokenRow(env: Env, hash: string) {
  return env.DB.prepare(`SELECT t.token_hash,t.session_id,t.expires_at,t.used_at,s.user_id,s.role,s.expires_at AS session_expires,s.revoked_at
    FROM staff_refresh_tokens t JOIN staff_sessions s ON s.id=t.session_id WHERE t.token_hash=?`).bind(hash).first<RefreshRow>();
}
async function rotation(env: Env, sessionId: string, key: string) {
  return env.DB.prepare("SELECT token_hash,encrypted_response FROM staff_refresh_rotations WHERE session_id=? AND request_key=?").bind(sessionId, key).first<Rotation>();
}
async function replayDetected(env: Env, row: RefreshRow): Promise<Response> {
  const correlationId = crypto.randomUUID();
  await env.DB.prepare("INSERT OR IGNORE INTO staff_refresh_replays(token_hash,user_id,created_at,correlation_id) VALUES(?,?,?,?)")
    .bind(row.token_hash, row.user_id, Date.now(), correlationId).run();
  return authFailure(env, "AUTH_005", row.user_id);
}

/** Public staff session endpoints. Credentials, JWTs and refresh tokens are never written to logs. */
export async function staffAuthApi(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (!["/api/auth/login", "/api/auth/refresh", "/api/auth/revoke"].includes(path)) return null;
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!jwtKey(env)) return json({ error: "Staff sessions are not configured", code: "AUTH_NOT_CONFIGURED", message: "Staff sessions are not configured", correlationId: crypto.randomUUID() }, 503);
  try {
    if (path === "/api/auth/revoke" && !(request.headers.get("Authorization") ?? "").startsWith("Bearer ")) return authFailure(env, "AUTH_001");
    const body = await readObject(request).catch(() => null);
    if (!body) return failure(env, "VALIDATION_FAILED", "Expected a valid request", 400);
    if (path === "/api/auth/login") {
      const address = request.headers.get("CF-Connecting-IP") ?? "unknown";
      const source = await sha256(`${env.STAFF_JWT_SECRET}:${address.slice(0, 80)}`);
      try { await env.DB.prepare("INSERT INTO staff_login_attempts(id,source_hash,created_at) VALUES(?,?,?)").bind(crypto.randomUUID(), source, Date.now()).run(); }
      catch (cause) { if (cause instanceof Error && /staff login rate limit/i.test(cause.message)) return failure(env, "RATE_001", "Too many sign-in attempts", 429); throw cause; }
      const credential = typeof body.credential === "string" ? body.credential : typeof body.password === "string" ? body.password : "";
      if (!credential || credential.length > 4000) return authFailure(env, "AUTH_002");
      const headers = new Headers(request.headers); headers.set("Authorization", `Bearer ${credential}`);
      const identity = await staffCredentialIdentity(new Request(request.url, { headers }), env);
      if (!identity || (body.email !== undefined && (typeof body.email !== "string" || body.email !== identity.id))) return authFailure(env, "AUTH_002");
      const now = Date.now(), sessionId = crypto.randomUUID(), refresh = randomRefresh(), hash = await sha256(refresh);
      const accessToken = await signStaffJwt(env, { userId: identity.id, role: identity.role, sessionId, tokenId: crypto.randomUUID() }, now);
      const correlationId = crypto.randomUUID();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,?,?,?,?)").bind(sessionId, identity.id, identity.role, now, now + sessionLifetime),
        env.DB.prepare("INSERT INTO staff_refresh_tokens(token_hash,session_id,created_at,expires_at) VALUES(?,?,?,?)").bind(hash, sessionId, now, now + refreshLifetime),
        env.DB.prepare("INSERT INTO security_audit(id,event_type,actor,role,resource,details,created_at) VALUES(?,?,?,?,?,?,?)")
          .bind(crypto.randomUUID(), "staff_session_created", identity.id, identity.role, "staff.session", JSON.stringify({ correlationId, sessionId }), new Date(now).toISOString()),
      ]);
      return json({ accessToken, refreshToken: refresh, sessionId, expiresIn: 900, role: identity.role });
    }
    const key = request.headers.get("Idempotency-Key");
    if (!keyValid(key)) return failure(env, "VALIDATION_FAILED", "Idempotency-Key must contain 8–255 visible characters", 400);
    if (path === "/api/auth/refresh") {
      if (typeof body.refreshToken !== "string" || !/^[a-f0-9]{64}$/.test(body.refreshToken)) return authFailure(env, "AUTH_002");
      const hash = await sha256(body.refreshToken), row = await tokenRow(env, hash);
      if (!row) return authFailure(env, "AUTH_002");
      if (!staffStillConfigured(row.user_id, row.role, request, env)) return authFailure(env, "AUTH_004", row.user_id);
      const prior = await rotation(env, row.session_id, key);
      if (prior && prior.token_hash !== hash) return failure(env, "IDEMPOTENCY_CONFLICT", "Idempotency key was used for another refresh", 409, row.user_id);
      if (row.used_at !== null) {
        if (!prior) return replayDetected(env, row);
        if (row.revoked_at !== null) return authFailure(env, "AUTH_004", row.user_id);
        if (row.expires_at <= Date.now() || row.session_expires <= Date.now()) return authFailure(env, "AUTH_003", row.user_id);
        return json({ ...(await unseal(env, prior.encrypted_response)), replayed: true, idempotencyKey: key });
      }
      if (row.revoked_at !== null) return authFailure(env, "AUTH_004", row.user_id);
      const now = Date.now();
      if (row.expires_at <= now || row.session_expires <= now) return authFailure(env, "AUTH_003", row.user_id);
      const nextToken = randomRefresh(), nextHash = await sha256(nextToken);
      const accessToken = await signStaffJwt(env, { userId: row.user_id, role: row.role, sessionId: row.session_id, tokenId: crypto.randomUUID() }, now);
      const response = { accessToken, refreshToken: nextToken, sessionId: row.session_id, expiresIn: 900, role: row.role };
      const ciphertext = await seal(env, response);
      try {
        await env.DB.prepare(`INSERT INTO staff_refresh_rotations(id,session_id,token_hash,next_hash,request_key,encrypted_response,correlation_id,created_at,next_expires_at)
          VALUES(?,?,?,?,?,?,?,?,?)`).bind(crypto.randomUUID(), row.session_id, hash, nextHash, key, ciphertext, crypto.randomUUID(), now, Math.min(now + refreshLifetime, row.session_expires)).run();
      } catch (cause) {
        const current = await tokenRow(env, hash);
        const concurrent = await rotation(env, row.session_id, key);
        if (concurrent && concurrent.token_hash === hash && current?.revoked_at === null && current.session_expires > Date.now() && current.expires_at > Date.now()) return json({ ...(await unseal(env, concurrent.encrypted_response)), replayed: true, idempotencyKey: key });
        if (current?.revoked_at !== null && current?.revoked_at !== undefined) return authFailure(env, "AUTH_004", row.user_id);
        if (concurrent && concurrent.token_hash !== hash) return failure(env, "IDEMPOTENCY_CONFLICT", "Idempotency key was used for another refresh", 409, row.user_id);
        if (current?.used_at !== null && current?.used_at !== undefined) return replayDetected(env, current);
        throw cause;
      }
      return json({ ...response, replayed: false, idempotencyKey: key });
    }
    if (!sessionIdValid(body.sessionId) || (body.allSessions !== undefined && typeof body.allSessions !== "boolean")) return failure(env, "VALIDATION_FAILED", "A valid session ID is required", 400);
    const header = request.headers.get("Authorization") ?? "";
    if (!header.startsWith("Bearer ") || !header.slice(7)) return authFailure(env, "AUTH_001");
    const token = header.slice(7), signed = await verifySignedStaffJwt(token, env);
    if (signed.error) return authFailure(env, signed.error);
    const claims = signed.claims, allSessions = body.allSessions === true ? 1 : 0;
    const existing = () => env.DB.prepare("SELECT target_session_id,all_sessions FROM staff_revocations WHERE requester_session_id=? AND request_key=?")
      .bind(claims.sessionId, key).first<{ target_session_id: string; all_sessions: number }>();
    const previous = await existing();
    if (previous) return previous.target_session_id === body.sessionId && previous.all_sessions === allSessions ? json({ success: true, replayed: true, idempotencyKey: key }) : failure(env, "IDEMPOTENCY_CONFLICT", "Idempotency key was used for another revocation", 409, claims.userId);
    const verified = await verifyStaffJwt(token, env);
    if (verified.error || !staffStillConfigured(claims.userId, claims.role, request, env)) {
      const concurrent = await existing();
      if (concurrent && concurrent.target_session_id === body.sessionId && concurrent.all_sessions === allSessions) return json({ success: true, replayed: true, idempotencyKey: key });
      return authFailure(env, verified.error ?? "AUTH_004", claims.userId);
    }
    const target = await env.DB.prepare("SELECT id FROM staff_sessions WHERE id=? AND user_id=?").bind(body.sessionId, claims.userId).first();
    if (!target) return failure(env, "AUTH_004", "Session not found", 404, claims.userId);
    try {
      await env.DB.prepare(`INSERT INTO staff_revocations(id,requester_session_id,target_session_id,user_id,all_sessions,request_key,correlation_id,created_at)
        VALUES(?,?,?,?,?,?,?,?)`).bind(crypto.randomUUID(), claims.sessionId, body.sessionId, claims.userId, allSessions, key, crypto.randomUUID(), Date.now()).run();
    } catch (cause) {
      const concurrent = await existing();
      if (concurrent && concurrent.target_session_id === body.sessionId && concurrent.all_sessions === allSessions) return json({ success: true, replayed: true, idempotencyKey: key });
      if (concurrent) return failure(env, "IDEMPOTENCY_CONFLICT", "Idempotency key was used for another revocation", 409, claims.userId);
      throw cause;
    }
    return json({ success: true, replayed: false, idempotencyKey: key });
  } catch {
    return json({ error: "Staff session service is unavailable", code: "AUTH_UNAVAILABLE", message: "Staff session service is unavailable", correlationId: crypto.randomUUID() }, 503);
  }
}
