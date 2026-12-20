import type { Env } from "../types";
import { buildMissionControlV2Telemetry } from "../../../../services/sports-v2/telemetry.js";

const TELEMETRY_TIMEOUT_MS = 3_000;

/** Adds v2 details without replacing the existing mission-control JSON contract. */
export async function withMissionControlV2Telemetry(request: Request, response: Response, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== "GET" || url.pathname !== "/api/sports/mission-control" || !response.ok) return response;

  const headers = new Headers(response.headers);
  // The JSON body is replaced, so the original representation metadata no longer applies.
  for (const key of ["Content-Length", "Content-Encoding", "ETag"]) headers.delete(key);

  let base: Record<string, unknown>;
  try {
    const body: unknown = await response.clone().json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid mission-control response");
    base = body as Record<string, unknown>;
  } catch {
    console.error("MAX-SPORTS mission-control base response invalid");
    headers.set("Content-Type", "application/json");
    return Response.json({ error: "Portal data is unavailable" }, { status: 500, headers });
  }

  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const telemetry = await Promise.race([
      buildMissionControlV2Telemetry(env.DB),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Telemetry deadline exceeded")), TELEMETRY_TIMEOUT_MS);
      }),
    ]);
    return Response.json({
      ...base,
      systemHealth: telemetry.systemHealth,
      v2Telemetry: telemetry,
      activeDriftAlerts: telemetry.activeDriftAlerts,
      leaderboard: telemetry.leaderboard,
      recentClvTrend: telemetry.recentClvTrend,
    }, { status: response.status, headers });
  } catch {
    console.error("MAX-SPORTS v2 telemetry unavailable");
    // A valid base snapshot can still be shown, but it cannot establish full health.
    return Response.json({
      ...base,
      systemHealth: base.systemHealth === "critical" ? "critical" : "degraded",
    }, { status: response.status, headers });
  } finally {
    clearTimeout(timeout);
  }
}
