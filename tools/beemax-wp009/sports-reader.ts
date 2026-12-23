// Local service-binding rehearsal only. No deployment entry or Portal DB fallback.
import { timingSafeBytesEqual } from "../../apps/worker/src/crypto-hmac";
import { sportsApi } from "../../apps/worker/src/routes/sports";
import { withMissionControlV2Telemetry } from "../../apps/worker/src/routes/sports-v2-telemetry";

interface Reader {
  ENVIRONMENT: string;
  SPORTS_STAGING_DB?: D1Database;
  SPORTS_READ_GRANT?: string;
}

export async function stagingRead(request: Request, bindings: Reader): Promise<Response> {
  const db = bindings.SPORTS_STAGING_DB;
  const grant = bindings.SPORTS_READ_GRANT;
  if (bindings.ENVIRONMENT !== "staging" || !db || !grant?.trim()) {
    return new Response(null, { status: 503 });
  }
  if (request.url !== "https://sports.internal/api/sports/mission-control") {
    return new Response(null, { status: 404 });
  }
  if (request.method !== "GET") return new Response(null, { status: 405 });

  const encoder = new TextEncoder();
  const supplied = encoder.encode(request.headers.get("Authorization") ?? "");
  if (!timingSafeBytesEqual(supplied, encoder.encode("Bearer " + grant))) {
    return new Response(null, { status: 403 });
  }

  try {
    const env = { DB: db };
    const response = await sportsApi(request, env);
    if (response?.ok) return await withMissionControlV2Telemetry(request, response, env);
  } catch {
    // A failed read must not trigger a request to another service.
  }
  return new Response(null, { status: 503 });
}
