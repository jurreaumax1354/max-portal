import { describe, expect, it, vi } from "vitest";
import marketplace from "../src/marketplace-worker";
import type { Env } from "../src/types";

const request = () => new Request("https://marketplace.test/api/sports/mission-control?league=NBA");

describe("Marketplace sports mission control proxy", () => {
  it("forwards the read request with its configured service credential", async () => {
    const fetch = vi.fn(async (_request: Request) => Response.json({ systemHealth: "healthy" }));
    const env = { SPORTS_API: { fetch }, SPORTS_TELEMETRY_TOKEN: "synthetic-service-token" } as unknown as Env;
    const response = await marketplace.fetch(request(), env);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ systemHealth: "healthy" });
    const forwarded = fetch.mock.calls[0]![0];
    expect(forwarded.url).toBe("https://sports.internal/api/sports/mission-control?league=NBA");
    expect(forwarded.headers.get("Authorization")).toBe("Bearer synthetic-service-token");
  });

  it("fails closed when the service or credential is missing", async () => {
    const fetch = vi.fn();
    const noService = await marketplace.fetch(request(), {} as Env);
    const noToken = await marketplace.fetch(request(), { SPORTS_API: { fetch } } as unknown as Env);
    expect(noService.status).toBe(502);
    expect(noToken.status).toBe(502);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns an unavailable response when the bound service throws", async () => {
    const env = { SPORTS_API: { fetch: async () => { throw new Error("service unavailable"); } }, SPORTS_TELEMETRY_TOKEN: "synthetic-service-token" } as unknown as Env;
    const response = await marketplace.fetch(request(), env);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Marketplace service is temporarily unavailable" });
  });
});

it("keeps synthetic staff telemetry, headers and upstream diagnostics out of the storefront", async () => {
  for (const status of [200, 403]) {
    const env = { SPORTS_TELEMETRY_TOKEN: "synthetic", SPORTS_API: {
      fetch: async () => Response.json({ systemHealth: "healthy", icvActivity: ["private"],
        v2Telemetry: { leaderboard: ["private"] }, error: "private" },
        { status, headers: { "Set-Cookie": "private=fixture" } }),
    } } as unknown as Env;
    const response = await marketplace.fetch(request(), env);
    expect(response.status).toBe(status === 200 ? 200 : 502);
    expect(response.headers.has("Set-Cookie")).toBe(false);
    expect(await response.text()).not.toContain("private");
  }
});

function preview(environment: string, body: unknown, status = 200) {
  return marketplace.fetch(request(), {
    ENVIRONMENT: environment, SPORTS_TELEMETRY_TOKEN: "synthetic",
    SPORTS_API: { fetch: async () => Response.json(body, { status, headers: { "Set-Cookie": "private" } }) },
  } as unknown as Env);
}

it("limits the staging handshake to the registered standalone marker on success", async () => {
  const source = { source: "local-sports" };
  expect((await preview("production", source)).status).toBe(502);
  expect((await preview("staging", source, 403)).status).toBe(502);
  expect((await preview("staging", { source: "staff" })).status).toBe(502);
  expect((await preview("staging", { ...source, systemHealth: "invalid" })).status).toBe(502);
});

it("keeps staging summaries out of production and never publishes private rows or invented counts", async () => {
  const data = {
    systemHealth: "degraded", catalog: { teams: 0, internal: "staff" },
    v2Telemetry: { leaderboard: [], notes: "staff" }, icvActivity: ["private"],
  };
  const response = await preview("staging", data);
  expect(response.headers.has("Set-Cookie")).toBe(false);
  expect(await response.json()).toEqual({
    systemHealth: "degraded", catalog: { teams: 0 }, v2Telemetry: { leaderboard: [] },
  });
  expect(await (await preview("production", data)).json()).toEqual({ systemHealth: "degraded" });
  for (const teams of [-1, 1.5, "4", null]) {
    const hidden = await preview("staging", { ...data, catalog: { teams }, v2Telemetry: { leaderboard: ["staff"] } });
    expect(await hidden.json()).toEqual({ systemHealth: "degraded" });
  }
});
