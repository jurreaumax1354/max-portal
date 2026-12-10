import { afterEach, describe, expect, it, vi } from "vitest";
import { MlbDataProvider } from "../../../services/sports-data/providers/mlb.js";
import { NhlDataProvider } from "../../../services/sports-data/providers/nhl.js";
import { SportsDataWriteRepository } from "../../../services/sports-data/repository.js";
import { runDiscreteScoringMonteCarlo, SPORT_SIMULATION_PROFILES } from "../../../services/sports-v2/sport-profiles.js";
import type { SportsDataBundle } from "../../../services/sports-data/types.js";

const noopWriter = () => new SportsDataWriteRepository({} as unknown as D1Database);

describe("MAX-SPORTS MLB/NHL providers and discrete Monte Carlo", () => {
  afterEach(() => vi.restoreAllMocks());

  it("normalizes MLB raw and prefixed IDs and persists the matching bundle", async () => {
    let bundle: SportsDataBundle | undefined;
    const upsert = vi.spyOn(SportsDataWriteRepository.prototype, "upsert").mockImplementation(async (value) => {
      bundle = value;
      return { teamsUpserted: value.teams.length, gamesUpserted: value.games.length, playersUpserted: value.players.length, standingsUpserted: 0, injuriesUpserted: 0 };
    });
    const result = await new MlbDataProvider(noopWriter()).ingest({
      season: "2026",
      teams: [
        { id: "nyy", name: "New York Yankees", abbreviation: "nyy", league: "AL", division: "East" },
        { id: "mlb_team_lad", name: "Los Angeles Dodgers", abbreviation: "LAD", league: "NL", division: "West" },
      ],
      games: [{ id: "ws_g1", homeTeamId: "nyy", awayTeamId: "mlb_team_lad", scheduledAt: "2026-10-24T20:08:00Z", status: "FINAL", homeRuns: 5, awayRuns: 3, homePitcherId: "cole_45", awayPitcherId: "mlb_player_yamamoto_18", parkFactor: 1.04 }],
    });
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(bundle?.league.id).toBe("league_mlb");
    expect(bundle?.teams.map(({ id }) => id)).toEqual(["mlb_team_nyy", "mlb_team_lad"]);
    expect(bundle?.games[0]).toMatchObject({ id: "mlb_game_ws_g1", homeTeamId: "mlb_team_nyy", awayTeamId: "mlb_team_lad", status: "final", homeScore: 5, awayScore: 3 });
    expect(bundle?.players.map(({ id }) => id)).toEqual(["mlb_player_cole_45", "mlb_player_yamamoto_18"]);
    expect(result.games[0].homeStarterId).toBe("mlb_player_cole_45");
  });

  it("normalizes NHL raw and prefixed IDs and persists via repository upsert", async () => {
    let bundle: SportsDataBundle | undefined;
    const upsert = vi.spyOn(SportsDataWriteRepository.prototype, "upsert").mockImplementation(async (value) => {
      bundle = value;
      return { teamsUpserted: value.teams.length, gamesUpserted: value.games.length, playersUpserted: value.players.length, standingsUpserted: 0, injuriesUpserted: 0 };
    });
    const result = await new NhlDataProvider(noopWriter()).ingest({
      season: "2026-27",
      teams: [
        { id: "nyr", name: "New York Rangers", abbreviation: "nyr", conference: "Eastern", division: "Metropolitan" },
        { id: "nhl_team_edm", name: "Edmonton Oilers", abbreviation: "EDM", conference: "Western", division: "Pacific" },
      ],
      games: [{ id: "msg_001", homeTeamId: "nyr", awayTeamId: "nhl_team_edm", scheduledAt: "2026-12-08T19:00:00Z", status: "IN_PROGRESS", homeGoals: 2, awayGoals: 2, homeGoalieId: "shesterkin_31", awayGoalieId: null }],
    });
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(bundle?.league.id).toBe("league_nhl");
    expect(bundle?.teams.map(({ id }) => id)).toEqual(["nhl_team_nyr", "nhl_team_edm"]);
    expect(bundle?.games[0]).toMatchObject({ id: "nhl_game_msg_001", status: "in_progress", homeScore: 2, awayScore: 2 });
    expect(bundle?.players.map(({ id }) => id)).toEqual(["nhl_player_shesterkin_31"]);
    expect(result.games[0].awayStarterId).toBeNull();
  });

  it("produces repeatable MLB negative-binomial and NHL Poisson simulations", () => {
    expect(SPORT_SIMULATION_PROFILES.MLB.distribution).toBe("neg_binomial");
    expect(SPORT_SIMULATION_PROFILES.NHL.distribution).toBe("poisson");
    const mlbInput = { sport: "MLB" as const, homeExpectedScore: 4.8, awayExpectedScore: 3.9, parkOrRinkFactor: 1.05, runs: 2000, seed: 90210 };
    const mlbA = runDiscreteScoringMonteCarlo(mlbInput);
    const mlbB = runDiscreteScoringMonteCarlo(mlbInput);
    expect(mlbA).toEqual(mlbB);
    expect(mlbA.scoringModel).toBe("neg_binomial");
    expect(mlbA.expectedHomeScore).toBe(5.04);
    expect(mlbA.expectedAwayScore).toBe(4.095);
    expect(mlbA.simulatedHomeWinProb).toBeGreaterThan(0.5);
    expect(mlbA.simulatedHomeWinProb).toBeLessThan(1);
    expect(mlbA.simulatedProjectedHomeScore).toBeGreaterThan(4.7);
    expect(mlbA.simulatedProjectedHomeScore).toBeLessThan(5.4);
    expect(mlbA.simulatedProjectedAwayScore).toBeGreaterThan(3.7);
    expect(mlbA.simulatedProjectedAwayScore).toBeLessThan(4.5);
    expect(mlbA.simulatedProjectedTotal).toBeGreaterThan(7);

    const nhlInput = { sport: "NHL" as const, homeExpectedScore: 3.3, awayExpectedScore: 2.7, runs: 2000, seed: 777123 };
    const nhlA = runDiscreteScoringMonteCarlo(nhlInput);
    const nhlB = runDiscreteScoringMonteCarlo(nhlInput);
    expect(nhlA).toEqual(nhlB);
    expect(nhlA.scoringModel).toBe("poisson");
    expect(nhlA.expectedHomeScore).toBe(3.3);
    expect(nhlA.expectedAwayScore).toBe(2.7);
    expect(nhlA.simulatedHomeWinProb).toBeGreaterThan(0.5);
    expect(nhlA.simulatedProjectedTotal).toBeGreaterThan(4.5);
  });
});
