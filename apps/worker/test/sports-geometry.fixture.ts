import { at, enroll, event } from "./sports-matchup.fixture";
import {
  mapEvent,
  observe,
  type ObservationInput,
} from "../src/sports-matchup";
import type { Play, Packet } from "../../../services/sports-data/nfl-geometry";
export function snap(i: number, offense: string, defense: string): Play {
  return {
    id: String(i),
    offense,
    defense,
    possession: `series-${Math.floor(i / 4)}`,
    quarter: 1 + (i % 4),
    clock: null,
    down: 1 + (i % 3),
    distance: i % 2 ? 5 : 10,
    yardsToGoal: null,
    before: i % 2 ? [7, 0] : [0, 7],
    after: null,
    type: "pass",
    penalty: false,
    nullified: false,
    rushOpportunity: true,
    blockOpportunity: true,
    pressure: i < 3,
    sack: i < 2,
    disruption: i < 4,
    turnover: i === 0,
    yards: i === 4 ? 24 : 0,
    outcome: null,
    formation: null,
    personnel: null,
    alignment: null,
    injury: null,
    substitution: null,
  };
}
export async function prepare(db: D1Database) {
  const base = await enroll(db);
  for (const team of ["h", "a"]) {
    await observe(db, {
      ...base,
      team,
      value: team,
      raw: { synthetic: true, team },
      reference: "fixture://identity/" + team,
    });
    const other = team + "x";
    const gameId = "prior-" + team;
    await db
      .prepare(
        `INSERT INTO sports_teams(id,league_id,name,city,abbreviation) VALUES(?1,'league_nfl',?1,'Synthetic',?1)`,
      )
      .bind(other)
      .run();
    await db
      .prepare(
        `INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season) VALUES(?,'league_nfl',?,?,?,2098)`,
      )
      .bind(gameId, team, other, at(-48))
      .run();
  }
  return base;
}
export async function packetFor(
  db: D1Database,
  base: ObservationInput,
  team: string,
  plays: Play[],
  hour = 6,
) {
  const gameId = "prior-" + team;
  const anchor = await mapEvent(
    db,
    {
      ...event,
      homeTeamId: team,
      awayTeamId: team + "x",
      season: 2098,
      gameDate: at(-48),
      published: at(-54),
      observed: at(-53),
      ingested: at(-52),
      event: gameId,
      reference: "fixture://" + gameId,
      raw: { synthetic: true, gameId },
    },
    gameId,
  );
  const value: Packet = {
    synthetic: true,
    gameId,
    eventReceipt: anchor.id,
    ended: at(-44),
    plays,
  };
  return {
    ...base,
    team,
    category: "stat" as const,
    field: "nfl-plays:" + gameId,
    reference: `fixture://plays/${gameId}`,
    value,
    raw: value,
    published: at(hour),
    observed: at(hour + 1),
    ingested: at(hour + 2),
  };
}
export async function seedGeometry(db: D1Database) {
  const base = await prepare(db);
  for (const team of ["h", "a"]) {
    const other = team + "x";
    const defense = team === "h" ? 10 : 20,
      offense = team === "a" ? 10 : 20;
    const plays = [
      ...Array.from({ length: defense }, (_, i) => snap(i, other, team)),
      ...Array.from({ length: offense }, (_, i) => ({
        ...snap(i, team, other),
        id: `off-${i}`,
      })),
    ];
    await observe(
      db,
      await packetFor(db, base, team, plays, team === "h" ? 6 : 12),
    );
  }
}
