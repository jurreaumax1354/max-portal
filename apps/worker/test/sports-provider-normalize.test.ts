import { expect, it } from "vitest";
import { normalizeCandidate } from "../src/sports-provider-normalize";
import type { CandidateObservation } from "../src/sports-provider-normalize";

it("retains provider identities and does not infer canonical games or missing team IDs", () => {
  const odds: CandidateObservation = { provider: "the-odds-api", league: "NBA", eventId: "source-event", homeName: "Synthetic Home", awayName: "Synthetic Away", scheduledAt: "2026-12-27T20:00:00.000Z", completed: false, homeScore: null, awayScore: null, sourceUpdatedAt: null, receivedAt: "2026-12-27T20:01:00.000Z" };
  expect(normalizeCandidate(odds)).toMatchObject({ provider: "the-odds-api", sourceEventId: "source-event", home: { sourceTeamId: null, canonicalTeamId: null }, away: { sourceTeamId: null, canonicalTeamId: null }, canonicalGameId: null, qualification: "unverified", sourceUpdatedAt: null });
});

it("preserves provider-specific IDs and unzoned source text without inventing timestamps", () => {
  const source: CandidateObservation = { provider: "thesportsdb", league: "NBA", eventId: "source-event", season: "2024-2025", home: { id: "home-1", name: "Synthetic Home" }, away: { id: "away-1", name: "Synthetic Away" }, scheduledAt: null, sourceStartText: "2025-01-05T00:00:00", providerStatus: "FT", homeScore: 119, awayScore: 105, sourceUpdatedAt: null, receivedAt: "2026-12-27T20:01:00.000Z" };
  expect(normalizeCandidate(source)).toMatchObject({ sourceEventId: "source-event", season: "2024-2025", home: { sourceTeamId: "home-1", canonicalTeamId: null }, scheduledAt: null, sourceStartText: "2025-01-05T00:00:00", sourceUpdatedAt: null, canonicalGameId: null, qualification: "unverified" });
});

it("keeps independently sourced team and event identities separate", () => {
  const shared = { league: "NFL" as const, eventId: "event", season: 2026, home: { id: "h", name: "Synthetic Home", abbreviation: "H", location: "City H" }, away: { id: "a", name: "Synthetic Away", abbreviation: "A", location: "City A" }, scheduledAt: null, homeScore: null, awayScore: null, sourceUpdatedAt: null, receivedAt: "2026-12-27T20:01:00.000Z" };
  const bdl: CandidateObservation = { ...shared, provider: "balldontlie", status: "scheduled" };
  const radar: CandidateObservation = { ...shared, provider: "sportradar", home: { id: "h2", name: "Synthetic Home", alias: "H" }, away: { id: "a2", name: "Synthetic Away", alias: "A" }, providerStatus: "scheduled", deleted: null };
  const a = normalizeCandidate(bdl), b = normalizeCandidate(radar);
  expect(a).toMatchObject({ provider: "balldontlie", home: { sourceTeamId: "h" }, canonicalGameId: null });
  expect(b).toMatchObject({ provider: "sportradar", home: { sourceTeamId: "h2" }, canonicalGameId: null });
});
