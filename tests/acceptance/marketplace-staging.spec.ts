import { env } from "cloudflare:test";
import { expect, it, vi } from "vitest";
import marketplace from "../../apps/worker/src/marketplace-worker";
import type { Env } from "../../apps/worker/src/types";

// Local binding contract only. The target Worker name must be checked separately.
const origin = "https://staging.example.invalid";
const path = "/api/sports/mission-control";
const request = () => new Request(origin + path, { headers: { Origin: origin } });
const staging = {
  ...(env as unknown as Env),
  ENVIRONMENT: "staging",
  ALLOWED_ORIGINS: origin,
  SPORTS_API: undefined,
  SPORTS_TELEMETRY_TOKEN: undefined,
} as Env;

it("keeps staging Sports unavailable without a service or telemetry grant", async () => {
  const fetch = vi.fn();
  const missing = await marketplace.fetch(request(), { ...staging, SPORTS_TELEMETRY_TOKEN: "fixture" });
  expect(missing.status).toBe(502);
  const denied = await marketplace.fetch(request(), { ...staging, SPORTS_API: { fetch } as unknown as Fetcher });
  expect(denied.status).toBe(502);
  expect(fetch).not.toHaveBeenCalled();
});

it("uses the supplied isolated Sports binding for staging reads only", async () => {
  const fetch = vi.fn(async (_req: Request) =>
    Response.json({ systemHealth: "degraded", source: "local-sports" }),
  );
  const bindings = { ...staging, SPORTS_API: { fetch } as unknown as Fetcher, SPORTS_TELEMETRY_TOKEN: "fixture" };
  const denied = await marketplace.fetch(new Request(request(), { method: "POST" }), bindings);
  expect(denied.status).toBe(405);
  expect(fetch).not.toHaveBeenCalled();
  const response = await marketplace.fetch(request(), bindings);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ systemHealth: "degraded" });
  expect(fetch).toHaveBeenCalledOnce();
  const [forwarded] = fetch.mock.calls[0]!;
  expect(forwarded.url).toBe("https://sports.internal" + path);
  expect(forwarded.method).toBe("GET");
  expect(forwarded.headers.get("Authorization")).toBe("Bearer fixture");
});
