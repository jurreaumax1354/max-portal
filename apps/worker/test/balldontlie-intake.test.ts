import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchBallDontLieGames } from "../src/balldontlie-intake";

const nbaTeam = (id: number) => ({ id, name: `Team ${id}`, city: `City ${id}`, abbreviation: `T${id}` });
const nflTeam = (id: number) => ({ id, name: `Team ${id}`, location: `City ${id}`, abbreviation: `T${id}` });
const nbaGame = (id: number) => ({ id, season: 2026, status_state: "scheduled", date: "2026-12-27", datetime: null, home_team: nbaTeam(1), visitor_team: nbaTeam(2), home_team_score: 0, visitor_team_score: 0 });
const nflGame = { id: 42, season: 2026, status_state: "final", date: "2026-12-27T20:00:00Z", updated_at: "2026-12-27T23:00:00Z", home_team: nflTeam(1), visitor_team: nflTeam(2), home_team_score: 24, visitor_team_score: 17 };
const response = (data: unknown[], next_cursor?: number) => new Response(JSON.stringify({ data, meta: { next_cursor } }), { status: 200 });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("BALLDONTLIE unqualified intake", () => {
  it("reads NBA pages independently and retains unknown times and scores", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://api.balldontlie.io");
      expect(url.pathname).toBe("/nba/v1/games");
      expect(url.searchParams.get("dates[]")).toBe("2026-12-27");
      expect((init?.headers as Record<string, string>).Authorization).toBe("fixture-key");
      if (!url.searchParams.has("cursor")) return response([nbaGame(1)], 10);
      expect(url.searchParams.get("cursor")).toBe("10");
      return response([{ ...nbaGame(2), status_state: "in_progress", datetime: "2026-12-27T20:30:00Z", home_team_score: 9, visitor_team_score: 7 }]);
    });
    vi.stubGlobal("fetch", fetchMock);
    const records = await fetchBallDontLieGames("NBA", "2026-12-27", "fixture-key");
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({ provider: "balldontlie", league: "NBA", eventId: "1", scheduledAt: null, sourceUpdatedAt: null, homeScore: null, awayScore: null });
    expect(records[1]).toMatchObject({ eventId: "2", scheduledAt: "2026-12-27T20:30:00.000Z", status: "in_progress", homeScore: 9, awayScore: 7, sourceUpdatedAt: null });
    expect(Number.isFinite(Date.parse(records[0].receivedAt))).toBe(true);
  });

  it("retains the NFL event identifier, source timestamp and final score", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      expect(new URL(String(input)).pathname).toBe("/nfl/v1/games");
      return response([nflGame]);
    }));
    const [record] = await fetchBallDontLieGames("NFL", "2026-12-27", "fixture-key");
    expect(record).toMatchObject({ eventId: "42", scheduledAt: "2026-12-27T20:00:00.000Z", sourceUpdatedAt: "2026-12-27T23:00:00.000Z", homeScore: 24, awayScore: 17, home: { id: "1", location: "City 1" } });
  });

  it("rejects incomplete or duplicated pages and invalid records", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response([nbaGame(1)], 10)));
    await expect(fetchBallDontLieGames("NBA", "2026-12-27", "fixture-key")).rejects.toThrow("Duplicate provider event");
    vi.stubGlobal("fetch", vi.fn(async () => response([{ ...nflGame, updated_at: null }])));
    await expect(fetchBallDontLieGames("NFL", "2026-12-27", "fixture-key")).rejects.toThrow("Missing provider update timestamp");
    vi.stubGlobal("fetch", vi.fn(async () => response([{ ...nbaGame(1), home_team: nbaTeam(2) }])));
    await expect(fetchBallDontLieGames("NBA", "2026-12-27", "fixture-key")).rejects.toThrow("Invalid provider matchup");
  });

  it("rejects invalid dates and does not leak credentials on provider failure", async () => {
    const fetchMock = vi.fn(async () => new Response("denied", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchBallDontLieGames("NBA", "2026-02-30", "secret-key")).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
    const error = await fetchBallDontLieGames("NBA", "2026-12-27", "secret-key").catch((cause: Error) => cause);
    expect(String(error)).toContain("401");
    expect(String(error)).not.toContain("secret-key");
  });
});
