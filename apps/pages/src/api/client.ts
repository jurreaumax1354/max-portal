export interface ApiError extends Error { status?: number; code?: string; }

function errorMessage(body: unknown, fallback: string): string {
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") return body.error;
  if (typeof body === "string" && body.trim()) {
    const text = body.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (text && !/^<!doctype html/i.test(body)) return text.slice(0, 500);
  }
  return fallback;
}

export function makeApiError(status: number, body: unknown): ApiError {
  const error = new Error(errorMessage(body, `API Error ${status}`)) as ApiError;
  error.status = status;
  if (body && typeof body === "object" && "code" in body && typeof body.code === "string") error.code = body.code;
  if (status === 503 && !error.code && body && typeof body === "object" && "status" in body && body.status === "UNCONFIGURED") error.code = "UNCONFIGURED";
  return error;
}

export function isRetryableApiError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const status = (error as ApiError).status;
  return status === undefined || status >= 500;
}

let staffToken = "";
interface StaffSession { refreshToken: string; sessionId: string; expiresAt: number; pendingKey?: string; revokeKey?: string }
let staffSession: StaffSession | null = null;
let sessionGeneration = 0;
let refreshInFlight: Promise<void> | null = null;
export function setStaffToken(token: string) { staffToken = token; staffSession = null; refreshInFlight = null; sessionGeneration++; }
export function setStaffSession(accessToken: string, refreshToken: string, sessionId: string, expiresIn: number) {
  staffToken = accessToken; staffSession = { refreshToken, sessionId, expiresAt: Date.now() + expiresIn * 1000 }; refreshInFlight = null; sessionGeneration++;
}
export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

async function refreshStaffSession(): Promise<void> {
  if (refreshInFlight) return refreshInFlight;
  const session = staffSession;
  if (!session) throw new Error("Staff session is unavailable");
  const generation = sessionGeneration;
  session.pendingKey ??= crypto.randomUUID();
  const pending = (async () => {
    const response = await fetch(`${API_URL}/api/auth/refresh`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": session.pendingKey! }, body: JSON.stringify({ refreshToken: session.refreshToken }) });
    const body = await response.json().catch(() => undefined) as { error?: string; accessToken?: unknown; refreshToken?: unknown; sessionId?: unknown; expiresIn?: unknown } | undefined;
    if (!response.ok) {
      if (response.status === 401 && generation === sessionGeneration) { setStaffToken(""); window.dispatchEvent(new Event("portal-session-expired")); }
      throw makeApiError(response.status, body);
    }
    if (!body || typeof body.accessToken !== "string" || typeof body.refreshToken !== "string" || body.sessionId !== session.sessionId || typeof body.expiresIn !== "number" || body.expiresIn <= 0) throw new Error("Invalid staff session response");
    if (generation !== sessionGeneration) return;
    staffToken = body.accessToken; staffSession = { refreshToken: body.refreshToken, sessionId: session.sessionId, expiresAt: Date.now() + body.expiresIn * 1000, revokeKey: session.revokeKey };
    window.dispatchEvent(new CustomEvent("portal-session-refreshed", { detail: { token: staffToken } }));
  })();
  refreshInFlight = pending;
  try { await pending; } finally { if (refreshInFlight === pending) refreshInFlight = null; }
}
export async function revokeStaffSession(): Promise<void> {
  if (!staffSession) return;
  staffSession.revokeKey ??= crypto.randomUUID();
  await api("/api/auth/revoke", { method: "POST", headers: { "Idempotency-Key": staffSession.revokeKey }, body: JSON.stringify({ sessionId: staffSession.sessionId }) });
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  const customAuthorization = headers.has("Authorization");
  if (!customAuthorization && staffSession && path !== "/api/auth/login" && path !== "/api/auth/refresh" && staffSession.expiresAt <= Date.now() + 30000) await refreshStaffSession();
  if (staffToken && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${staffToken}`);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch (cause) {
    if (cause instanceof Error) throw cause;
    throw new Error("Network request failed");
  }

  const mayReplay = !options.method || options.method.toUpperCase() === "GET" || headers.has("Idempotency-Key");
  if (response.status === 401 && !customAuthorization && staffSession && path !== "/api/auth/login" && path !== "/api/auth/refresh") {
    if (headers.get("Authorization") === `Bearer ${staffToken}`) await refreshStaffSession();
    if (mayReplay) { headers.set("Authorization", `Bearer ${staffToken}`); response = await fetch(`${API_URL}${path}`, { ...options, headers }); }
    else throw new Error("Session refreshed. Please repeat the request.");
  }

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!response.ok) {
    let body: unknown;
    if (contentType.includes("json")) body = await response.json().catch(() => undefined);
    else body = await response.text().catch(() => "");
    if (response.status === 401 && staffToken) window.dispatchEvent(new Event("portal-session-expired"));
    throw makeApiError(response.status, body);
  }
  if (path.startsWith("/api/sports/research/film?") && contentType.startsWith("video/webm")) return await response.blob() as T;
  if (response.status === 204) return undefined as T;
  if (contentType.includes("json")) return response.json() as Promise<T>;
  const text = await response.text();
  if (!text.trim()) return undefined as T;
  try { return JSON.parse(text) as T; } catch { throw new Error("The API returned an unexpected non-JSON response"); }
}

/** Retry idempotent reads at most three times for network and server failures. */
export async function apiWithRetry<T>(path: string, options: RequestInit = {}, maxAttempts = 3): Promise<T> {
  const attempts = Math.max(1, Math.min(3, Math.floor(maxAttempts)));
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try { return await api<T>(path, options); }
    catch (error) {
      lastError = error;
      if (!isRetryableApiError(error) || attempt === attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
    }
  }
  throw lastError;
}
