import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchBallDontLieGames } from "../src/balldontlie-intake";
import { fetchSportsDbGames } from "../src/thesportsdb-intake";
import { FeedError } from "../src/scheduled";
import { ProvidersUnavailable, readWithFallback } from "../src/sports-provider-fallback";

const scope = "NBA:2025-01-05";
const event = { idEvent: "100", idLeague: "4387", strLeague: "NBA", idHomeTeam: "1", idAwayTeam: "2", strHomeTeam: "Synthetic Home", strAwayTeam: "Synthetic Away" };
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("read-only provider fallback", () => {
  it("falls back after bounded transient errors while preserving source and coverage", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => String(input).includes("balldontlie")
      ? new Response("busy", { status: 503, headers: { "Retry-After": "0" } })
      : Response.json({ events: [event] }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await readWithFallback<unknown>(scope, [
      { provider: "balldontlie", scope, read: () => fetchBallDontLieGames("NBA", "2025-01-05", "fixture-key") },
      { provider: "thesportsdb", scope, read: () => fetchSportsDbGames("NBA", "4387", "2025-01-05") },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(result).toMatchObject({ provider: "thesportsdb", failedProviders: ["balldontlie"], value: { coverage: "unverified", events: [{ provider: "thesportsdb", eventId: "100" }] } });
  });

  it("does not hide authorization or validation failures with fallback", async () => {
    const second = vi.fn(async () => "fallback");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("denied", { status: 401 })));
    await expect(readWithFallback<unknown>(scope, [
      { provider: "balldontlie", scope, read: () => fetchBallDontLieGames("NBA", "2025-01-05", "secret-key") },
      { provider: "other", scope, read: second },
    ])).rejects.toMatchObject({ category: "rejected", status: 401 });
    expect(second).not.toHaveBeenCalled();
    const invalid = new Error("Conflicting provider event");
    await expect(readWithFallback(scope, [
      { provider: "first", scope, read: async () => { throw invalid; } },
      { provider: "other", scope, read: second },
    ])).rejects.toBe(invalid);
    expect(second).not.toHaveBeenCalled();
  });

  it("rejects mismatched scopes and reports exhausted sources without payloads", async () => {
    const read = vi.fn(async () => { throw new FeedError("temporary", "temporary"); });
    await expect(readWithFallback(scope, [{ provider: "first", scope: "NFL:2025-01-05", read }])).rejects.toThrow("Invalid provider candidates");
    expect(read).not.toHaveBeenCalled();
    const error = await readWithFallback(scope, [{ provider: "first", scope, read }, { provider: "second", scope, read }]).catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(ProvidersUnavailable);
    expect((error as ProvidersUnavailable).failedProviders).toEqual(["first", "second"]);
  });
});
