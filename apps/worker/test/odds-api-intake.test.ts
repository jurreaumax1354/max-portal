import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchOddsApiScores } from "../src/odds-api-intake";

const row = { id: "event-1", sport_key: "basketball_nba", commence_time: "2026-12-27T20:00:00Z", completed: true, home_team: "Synthetic Home", away_team: "Synthetic Away", scores: [{ name: "Synthetic Home", score: "101" }, { name: "Synthetic Away", score: "99" }], last_update: "2026-12-27T22:00:00Z" };
const response = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { "x-requests-remaining": "499", "x-requests-last": "1" } });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("The Odds API scores intake", () => {
  it("retains source identity, scores, timestamps and quota without mapping team names", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://api.the-odds-api.com");
      expect(url.pathname).toBe("/v4/sports/basketball_nba/scores");
      expect(url.searchParams.get("apiKey")).toBe("fixture-key");
      return response([row]);
    }));
    const result = await fetchOddsApiScores("NBA", "fixture-key");
    expect(result).toMatchObject({ quotaRemaining: 499, quotaCost: 1, events: [{ provider: "the-odds-api", league: "NBA", eventId: "event-1", homeName: "Synthetic Home", awayName: "Synthetic Away", homeScore: 101, awayScore: 99, sourceUpdatedAt: "2026-12-27T22:00:00.000Z" }] });
    expect(Number.isFinite(Date.parse(result.events[0].receivedAt))).toBe(true);
  });

  it("keeps upcoming scores and update time unknown", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response([{ ...row, sport_key: "americanfootball_nfl", scores: null, last_update: null, completed: false }])));
    const result = await fetchOddsApiScores("NFL", "fixture-key");
    expect(result.events[0]).toMatchObject({ league: "NFL", completed: false, homeScore: null, awayScore: null, sourceUpdatedAt: null });
  });

  it("rejects conflicting event and score identities and does not leak a key on failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response([{ ...row, scores: [{ name: "Other", score: "1" }] }])));
    await expect(fetchOddsApiScores("NBA", "secret-key")).rejects.toThrow("Conflicting provider score");
    vi.stubGlobal("fetch", vi.fn(async () => response([row, row])));
    await expect(fetchOddsApiScores("NBA", "secret-key")).rejects.toThrow("Conflicting provider event");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("denied", { status: 401 })));
    const error = await fetchOddsApiScores("NBA", "secret-key").catch((cause: Error) => cause);
    expect(String(error)).toContain("401");
    expect(String(error)).not.toContain("secret-key");
  });

  it("rejects oversized provider responses", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x".repeat(1_048_577), { status: 200 })));
    await expect(fetchOddsApiScores("NBA", "fixture-key")).rejects.toThrow("Invalid feed response");
  });
});
