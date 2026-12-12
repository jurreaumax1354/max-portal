import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../../apps/worker/src/index";
import { sha256 } from "../../apps/worker/src/access";
import type { Env } from "../../apps/worker/src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const secret = "synthetic-only-staff-signing-secret-at-least-32-bytes";
const testEnv = { ...bindings, STAFF_JWT_SECRET: secret };
beforeAll(async () => { await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS); });
async function call(path: string, options: { method?: string; body?: unknown; token?: string; key?: string; ip?: string; extra?: Partial<Env> } = {}) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, { method: options.method ?? "GET", headers: {
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}), ...(options.key ? { "Idempotency-Key": options.key } : {}),
    "CF-Connecting-IP": options.ip ?? `198.51.100.${Math.floor(Math.random() * 220) + 1}`, "Content-Type": "application/json" },
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }) }), { ...testEnv, ...options.extra }, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
type Session = { accessToken: string; refreshToken: string; sessionId: string };
async function login(): Promise<Session> {
  const response = await call("/api/auth/login", { method: "POST", body: { credential: "synthetic-test-token" } });
  expect(response.status).toBe(200);
  return response.json() as Promise<Session>;
}
async function signed(sessionId: string, key: string, expires: number) {
  return new SignJWT({ sid: sessionId, role: "Governor" }).setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("portal-os1").setAudience("portal-os1-staff").setSubject("governor").setJti(crypto.randomUUID())
    .setIssuedAt(Math.floor(Date.now() / 1000) - 120).setExpirationTime(expires).sign(new TextEncoder().encode(key));
}

describe("staff JWT sessions", () => {
  it("issues access and refresh tokens while preserving opaque staff credentials", async () => {
    const session = await login();
    expect((await call("/api/session", { token: session.accessToken })).status).toBe(200);
    expect((await call("/api/session", { token: "synthetic-test-token" })).status).toBe(200);
    const stored = await bindings.DB.prepare("SELECT token_hash FROM staff_refresh_tokens WHERE session_id=?").bind(session.sessionId).first<{ token_hash: string }>();
    expect(stored?.token_hash).toBe(await sha256(session.refreshToken));
    expect(stored?.token_hash).not.toBe(session.refreshToken);
  });
  it("isolates session owners and denies concurrent protected reads after logout", async () => {
    const owner = await login();
    const other = await (await call("/api/auth/login",{method:"POST",body:{credential:"synthetic-second-governor-token"}})).json() as Session;
    const revoke = (token:string) => call("/api/auth/revoke",{method:"POST",token,key:crypto.randomUUID(),body:{sessionId:owner.sessionId}});
    const list = async (token:string) => {
      const r = await call("/api/security/internal/my-sessions",{token});
      expect(r.status).toBe(200);
      return (await r.json() as {items:{id:string;status:string}[]}).items;
    };
    expect(await list(owner.accessToken)).toContainEqual(expect.objectContaining({id:owner.sessionId,status:"active"}));
    expect((await list(other.accessToken)).some(row=>row.id===owner.sessionId)).toBe(false);
    expect((await revoke(other.accessToken)).status).toBe(404);
    expect((await revoke(owner.accessToken)).status).toBe(200);
    const responses = await Promise.all(["/api/session","/api/bemax/conversations","/api/workflows"].map(path=>call(path,{token:owner.accessToken})));
    expect(responses.map(r=>r.status)).toEqual([401,401,401]);
    const fresh = await login();
    expect(await list(fresh.accessToken)).toContainEqual(expect.objectContaining({id:owner.sessionId,status:"revoked"}));
    expect((await call("/api/session",{token:other.accessToken})).status).toBe(200);
  });
  it("rejects expired and invalid signatures with correlated audit records", async () => {
    const session = await login();
    const expired = await signed(session.sessionId, secret, Math.floor(Date.now() / 1000) - 1);
    const invalid = await signed(session.sessionId, "another-synthetic-signing-secret-that-is-long", Math.floor(Date.now() / 1000) + 900);
    for (const [token, code] of [[expired, "AUTH_003"], [invalid, "AUTH_002"]] as const) {
      const response = await call("/api/workflows", { token });
      expect(response.status).toBe(401);
      const body = await response.json() as { code: string; correlationId: string };
      expect(body.code).toBe(code);
      const audit = await bindings.DB.prepare("SELECT details FROM security_audit WHERE event_type='auth_failure' AND details LIKE ? ORDER BY rowid DESC LIMIT 1")
        .bind(`%${body.correlationId}%`).first<{ details: string }>();
      expect(JSON.parse(audit!.details)).toMatchObject({ code, correlationId: body.correlationId });
    }
    const missing = await call("/api/workflows");
    expect(await missing.json()).toMatchObject({ code: "AUTH_001" });
  });
  it("revokes one session idempotently while another session remains active", async () => {
    const one = await login(), two = await login();
    const revoke = () => call("/api/auth/revoke", { method: "POST", token: one.accessToken, key: "revoke-session-one", body: { sessionId: one.sessionId } });
    expect(await (await revoke()).json()).toMatchObject({ success: true, replayed: false });
    expect(await (await revoke()).json()).toMatchObject({ success: true, replayed: true });
    const denied = await call("/api/workflows", { token: one.accessToken });
    expect(denied.status).toBe(401);
    expect(await denied.json()).toMatchObject({ code: "AUTH_004" });
    expect((await call("/api/session", { token: two.accessToken })).status).toBe(200);
    const refresh = await call("/api/auth/refresh", { method: "POST", key: "refresh-revoked", body: { refreshToken: one.refreshToken } });
    expect(await refresh.json()).toMatchObject({ code: "AUTH_004" });
  });
  it("replays a concurrent refresh safely and revokes all sessions on reuse with another key", async () => {
    const one = await login(), two = await login();
    const refresh = (key: string) => call("/api/auth/refresh", { method: "POST", key, body: { refreshToken: one.refreshToken } });
    const responses = await Promise.all([refresh("rotate-same-key"), refresh("rotate-same-key")]);
    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    const results = await Promise.all(responses.map((r) => r.json() as Promise<Session & { replayed: boolean }>));
    expect(results[0]?.refreshToken).toBe(results[1]?.refreshToken);
    expect(results.map((r) => r.replayed).sort()).toEqual([false, true]);
    expect(results[0]?.refreshToken).not.toBe(one.refreshToken);
    const stolen = await refresh("different-reuse-key");
    expect(stolen.status).toBe(401);
    expect(await stolen.json()).toMatchObject({ code: "AUTH_005" });
    for (const token of [one.accessToken, two.accessToken, results[0]!.accessToken]) {
      const denied = await call("/api/session", { token });
      expect(denied.status).toBe(401);
      expect(await denied.json()).toMatchObject({ code: "AUTH_004" });
    }
    const alert = await bindings.DB.prepare("SELECT severity FROM security_alerts WHERE category='refresh_reuse' ORDER BY rowid DESC LIMIT 1").first();
    expect(alert).toEqual({ severity: "critical" });
  });
  it("rejects malformed and expired refresh tokens", async () => {
    const session = await login();
    const malformed = await call("/api/auth/refresh", { method: "POST", key: "malformed-refresh", body: { refreshToken: "malformed" } });
    expect(await malformed.json()).toMatchObject({ code: "AUTH_002" });
    await bindings.DB.prepare("UPDATE staff_refresh_tokens SET expires_at=? WHERE token_hash=?").bind(Date.now() - 1, await sha256(session.refreshToken)).run();
    const expired = await call("/api/auth/refresh", { method: "POST", key: "expired-refresh", body: { refreshToken: session.refreshToken } });
    expect(await expired.json()).toMatchObject({ code: "AUTH_003" });
  });
  it("revokes all sessions when requested and accepts repeated revocation of an already revoked target", async () => {
    const first = await login(), second = await login();
    const revokeTarget = (key: string) => call("/api/auth/revoke", { method: "POST", token: second.accessToken, key, body: { sessionId: first.sessionId } });
    expect((await revokeTarget("first-target-revoke")).status).toBe(200);
    expect((await revokeTarget("second-target-revoke")).status).toBe(200);
    const all = await call("/api/auth/revoke", { method: "POST", token: second.accessToken, key: "revoke-all-sessions", body: { sessionId: second.sessionId, allSessions: true } });
    expect(all.status).toBe(200);
    expect(await (await call("/api/session", { token: second.accessToken })).json()).toMatchObject({ code: "AUTH_004" });
  });
  it("rate limits repeated invalid logins and records the denial", async () => {
    const options = { method: "POST", ip: "203.0.113.250", body: { credential: "incorrect" } };
    for (let i = 0; i < 10; i++) expect((await call("/api/auth/login", options)).status).toBe(401);
    const limited = await call("/api/auth/login", options);
    expect(limited.status).toBe(429);
    const body = await limited.json() as { code: string; correlationId: string };
    expect(body.code).toBe("RATE_001");
    expect(await bindings.DB.prepare("SELECT id FROM security_audit WHERE event_type='auth_failure' AND details LIKE ?").bind(`%${body.correlationId}%`).first()).not.toBeNull();
  });
  it("requires a JWT and an explicit enablement flag for production execution", async () => {
    const session = await login();
    const prod = { ENV: "production", ENVIRONMENT: "production", RESEARCH_RUNTIME_ENABLED: "true" };
    const opaque = await call("/api/runtime/workflows/unknown/resolve", { method: "POST", token: "synthetic-test-token", key: "opaque-runtime-key", extra: prod });
    expect(opaque.status).toBe(503);
    const jwt = await call("/api/runtime/workflows/unknown/resolve", { method: "POST", token: session.accessToken, key: "jwt-runtime-key", extra: prod });
    expect(jwt.status).toBe(404);
  });
});
