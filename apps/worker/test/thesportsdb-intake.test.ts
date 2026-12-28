import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSportsDbGames } from "../src/thesportsdb-intake";

const event = { idEvent: "100", idLeague: "4387", strLeague: "NBA", strSeason: "2024-2025", idHomeTeam: "1", idAwayTeam: "2", strHomeTeam: "Synthetic Home", strAwayTeam: "Synthetic Away", strTimestamp: "2025-01-05T00:00:00", strStatus: "FT", intHomeScore: "119", intAwayScore: "105" };
const response = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("TheSportsDB free-tier intake", () => {
  it("preserves provider identifiers and marks incomplete coverage and timezone unknown", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://www.thesportsdb.com");
      expect(url.pathname).toBe("/api/v1/json/123/eventsday.php");
      expect(url.searchParams.get("l")).toBe("4387");
      return response({ events: [event] });
    }));
    const result = await fetchSportsDbGames("NBA", "4387", "2025-01-05");
    expect(result.coverage).toBe("unverified");
    expect(result.events[0]).toMatchObject({ provider: "thesportsdb", league: "NBA", eventId: "100", scheduledAt: null, sourceStartText: "2025-01-05T00:00:00", sourceUpdatedAt: null, homeScore: 119, awayScore: 105 });
    expect(Number.isFinite(Date.parse(result.events[0].receivedAt))).toBe(true);
  });

  it("rejects API errors, conflicting leagues, duplicate IDs and malformed scores", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ events: [], Message: "Invalid League ID passed" })));
    await expect(fetchSportsDbGames("NBA", "4387", "2025-01-05")).rejects.toThrow("Invalid provider response");
    vi.stubGlobal("fetch", vi.fn(async () => response({ events: [{ ...event, strLeague: "NFL" }] })));
    await expect(fetchSportsDbGames("NBA", "4387", "2025-01-05")).rejects.toThrow("Conflicting provider event");
    vi.stubGlobal("fetch", vi.fn(async () => response({ events: [event, event] })));
    await expect(fetchSportsDbGames("NBA", "4387", "2025-01-05")).rejects.toThrow("Conflicting provider event");
    vi.stubGlobal("fetch", vi.fn(async () => response({ events: [{ ...event, intHomeScore: "unknown" }] })));
    await expect(fetchSportsDbGames("NBA", "4387", "2025-01-05")).rejects.toThrow("Invalid provider score");
  });

  it("validates calendar dates before requesting data", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(fetchSportsDbGames("NBA", "4387", "2025-02-30")).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
