import type { D1Database } from "@cloudflare/workers-types";
import { SportsDataWriteRepository } from "./repository.js";
import { NbaDataProvider } from "./providers/nba.js";
import { NflDataProvider } from "./providers/nfl.js";
import type { RawNbaPayload, RawNflPayload } from "./types.js";

/** Synthetic, repeatable fixtures for local development; not live provider data. */
export const SAMPLE_NFL_SEED_PAYLOAD: RawNflPayload = {
  season: 2026,
  teams: [
    { externalId: "kc", city: "Kansas City", nickname: "Chiefs", abbr: "KC", conference: "AFC", division: "West" },
    { externalId: "buf", city: "Buffalo", nickname: "Bills", abbr: "BUF", conference: "AFC", division: "East" },
  ],
  games: [
    { externalId: "2026_w14_buf_kc", homeTeamExternalId: "kc", awayTeamExternalId: "buf", kickoffIso: "2026-12-13T20:20:00Z", week: 14, state: "scheduled" },
    { externalId: "2026_w13_buf_kc", homeTeamExternalId: "buf", awayTeamExternalId: "kc", kickoffIso: "2026-12-06T18:00:00Z", week: 13, state: "final", homePoints: 27, awayPoints: 24 },
  ],
  players: [
    { externalId: "mahomes_15", teamExternalId: "kc", name: "Patrick Mahomes", pos: "QB", jersey: 15, availability: "active" },
    { externalId: "allen_17", teamExternalId: "buf", name: "Josh Allen", pos: "QB", jersey: 17, availability: "active" },
  ],
  standings: [
    { externalId: "kc_2026", teamExternalId: "kc", w: 11, l: 2, t: 0, pct: 0.846, divRank: 1, confRank: 1 },
    { externalId: "buf_2026", teamExternalId: "buf", w: 10, l: 3, t: 0, pct: 0.769, divRank: 1, confRank: 2 },
  ],
  injuries: [{ externalId: "nfl_inj_2026_1", playerExternalId: "allen_17", teamExternalId: "buf", designation: "Questionable", bodyPart: "Right Elbow", reportedAt: "2026-12-08T17:00:00Z" }],
};

export const SAMPLE_NBA_SEED_PAYLOAD: RawNbaPayload = {
  season: 2026,
  teams: [
    { teamId: "bos", city: "Boston", name: "Celtics", triCode: "BOS", conference: "Eastern", division: "Atlantic" },
    { teamId: "nyk", city: "New York", name: "Knicks", triCode: "NYK", conference: "Eastern", division: "Atlantic" },
  ],
  games: [
    { gameId: "2026_1209_nyk_bos", homeTeamId: "bos", awayTeamId: "nyk", tipoffIso: "2026-12-09T19:30:00Z", statusText: "scheduled" },
    { gameId: "2026_1205_bos_nyk", homeTeamId: "nyk", awayTeamId: "bos", tipoffIso: "2026-12-05T19:30:00Z", statusText: "final", homeScore: 112, awayScore: 118 },
  ],
  players: [
    { playerId: "tatum_0", teamId: "bos", fullName: "Jayson Tatum", position: "SF", jerseyNumber: 0, rosterStatus: "active" },
    { playerId: "brunson_11", teamId: "nyk", fullName: "Jalen Brunson", position: "PG", jerseyNumber: 11, rosterStatus: "active" },
  ],
  standings: [
    { standingId: "bos_2026", teamId: "bos", wins: 19, losses: 4, winPct: 0.826, divisionRank: 1, conferenceRank: 1 },
    { standingId: "nyk_2026", teamId: "nyk", wins: 16, losses: 7, winPct: 0.696, divisionRank: 2, conferenceRank: 3 },
  ],
  injuries: [{ injuryId: "nba_inj_2026_1", playerId: "brunson_11", teamId: "nyk", gameStatus: "Probable", reason: "Left Ankle Soreness", lastUpdated: "2026-12-08T16:15:00Z" }],
};

export async function seedSportsDatabase(db: D1Database) {
  const writer = new SportsDataWriteRepository(db);
  const [nfl, nba] = await Promise.all([
    new NflDataProvider(writer).ingest(SAMPLE_NFL_SEED_PAYLOAD, "synthetic-fixture"),
    new NbaDataProvider(writer).ingest(SAMPLE_NBA_SEED_PAYLOAD, "synthetic-fixture"),
  ]);
  return { nfl, nba };
}
