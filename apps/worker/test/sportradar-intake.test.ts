import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSportradarSchedule } from "../src/sportradar-intake";

const team = (id: string, alias: string) => ({ id, alias, name: `Synthetic ${alias}` });
const home = team("11111111-1111-4111-8111-111111111111", "HOME");
const away = team("22222222-2222-4222-8222-222222222222", "AWAY");
const game = { id: "33333333-3333-4333-8333-333333333333", status: "closed", scheduled: "2026-12-27T20:00:00+00:00", home, away };
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Sportradar trial schedule intake", () => {
  it("reads NFL current-week scoring without implying live freshness", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(new URL(String(input)).pathname).toBe("/nfl/official/trial/v7/en/games/current_week/schedule.json");
      expect((init?.headers as Record<string, string>)["x-api-key"]).toBe("fixture-key");
      return Response.json({ year: 2026, weeks: [{ games: [{ ...game, scoring: { home_points: 24, away_points: 17 } }] }] });
    }));
    const result = await fetchSportradarSchedule("NFL", "fixture-key");
    expect(result).toMatchObject({ coverage: "unverified", events: [{ provider: "sportradar", league: "NFL", season: 2026, providerStatus: "closed", homeScore: 24, awayScore: 17, sourceUpdatedAt: null }] });
    expect(result.events[0].scheduledAt).toBe("2026-12-27T20:00:00.000Z");
  });

  it("reads the NBA league-defined day independently and preserves unknown fields", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      expect(new URL(String(input)).pathname).toBe("/nba/trial/v8/en/games/2026/12/27/schedule.json");
      return Response.json({ league: { alias: "NBA" }, games: [{ ...game, season: { year: 2026 }, home_points: 101, away_points: 99 }] });
    }));
    const result = await fetchSportradarSchedule("NBA", "fixture-key", "2026-12-27");
    expect(result.events[0]).toMatchObject({ league: "NBA", eventId: game.id, season: 2026, homeScore: 101, awayScore: 99, sourceUpdatedAt: null });
  });

  it("rejects invalid scopes and conflicting records without leaking credentials", async () => {
    const mock = vi.fn(async () => Response.json({ league: { alias: "NBA" }, games: [game, game] }));
    vi.stubGlobal("fetch", mock);
    await expect(fetchSportradarSchedule("NFL", "secret-key", "2026-12-27")).rejects.toThrow("Invalid provider query");
    expect(mock).not.toHaveBeenCalled();
    await expect(fetchSportradarSchedule("NBA", "secret-key", "2026-12-27")).rejects.toThrow("Conflicting provider event");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("denied", { status: 401 })));
    const error = await fetchSportradarSchedule("NFL", "secret-key").catch((cause: Error) => cause);
    expect(String(error)).toContain("401");
    expect(String(error)).not.toContain("secret-key");
  });
});
