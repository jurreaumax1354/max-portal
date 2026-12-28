import { useCallback } from "react";
import { api } from "../api/client";
import { useApi } from "./useApi";

export type SportsGame = { id: string; leagueId: string; homeTeamId: string; awayTeamId: string; gameDate: string; season: number; weekNumber: number | null; status: string; homeScore: number | null; awayScore: number | null; sourceId: string | null; sourceEventId: string | null; sourceUpdatedAt: string | null; ingestedAt: string | null; lastIngestedAt: string | null };
export type SportsTeam = { id: string; leagueId: string; name: string; city: string; abbreviation: string; conferenceName: string | null; divisionName: string | null };

function get<T>(path: string, signal: AbortSignal): Promise<T> {
  return api<T>(path, { signal });
}
export function useLiveGames() { return useApi(useCallback((signal: AbortSignal) => get<{ games: SportsGame[] }>("/api/sports/games", signal), []), 30_000); }
export type CatalogFreshness = { leagueId: string; games: number; unknownSource: number; unknownSourceUpdate: number; unknownReceipt: number; oldestSourceUpdate: string | null; newestSourceUpdate: string | null; oldestReceipt: string | null; newestReceipt: string | null };
export function useCatalogFreshness() { return useApi(useCallback((signal: AbortSignal) => get<{ leagues: CatalogFreshness[] }>("/api/sports/catalog-freshness", signal), []), 30_000); }
export function useTeams() { return useApi(useCallback((signal: AbortSignal) => get<{ teams: SportsTeam[] }>("/api/sports/teams", signal), []), 300_000); }
export function usePlayers(teamId?: string, leagueId?: string) {
  const query = new URLSearchParams(); if (teamId) query.set("teamId", teamId); if (leagueId) query.set("leagueId", leagueId);
  return useApi(useCallback((signal: AbortSignal) => get<{ players: Array<{ id: string; teamId: string; leagueId: string; fullName: string; position: string; jerseyNumber: number | null; status: string }> }>(`/api/sports/players${query.size ? `?${query}` : ""}`, signal), [teamId, leagueId]));
}
export function useStandings(leagueId?: string, season?: number) {
  const query = new URLSearchParams(); if (leagueId) query.set("leagueId", leagueId); if (season) query.set("season", String(season));
  return useApi(useCallback((signal: AbortSignal) => get<{ standings: Array<{ id: string; leagueId: string; teamId: string; season: number; wins: number; losses: number; ties: number; winPct: number; divisionRank: number | null; conferenceRank: number | null }> }>(`/api/sports/standings${query.size ? `?${query}` : ""}`, signal), [leagueId, season]));
}
export function useGamePrediction() { return useApi(useCallback((signal: AbortSignal) => get<{ predictions: unknown[] }>("/api/sports/predictions", signal), []), 60_000); }
export function useSimulation() { return useApi(useCallback((signal: AbortSignal) => get<{ simulations: unknown[] }>("/api/sports/simulations", signal), []), 60_000); }
export function useInjuryForecast() { return useApi(useCallback((signal: AbortSignal) => get<{ injuries: unknown[] }>("/api/sports/injuries", signal), []), 60_000); }
export function useSeasonForecast() { return useApi(useCallback((signal: AbortSignal) => get<{ standings: unknown[] }>("/api/sports/standings", signal), []), 300_000); }
export function useOracle() { return useApi(useCallback((signal: AbortSignal) => get<{ generatedAt: string; systemHealth: string }>("/api/sports/mission-control", signal), []), 30_000); }
export function useVision() { return useApi(useCallback((signal: AbortSignal) => get<{ games: SportsGame[] }>("/api/sports/games", signal), [])); }
