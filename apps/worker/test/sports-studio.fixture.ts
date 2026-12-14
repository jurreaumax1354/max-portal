import { SportsDataWriteRepository } from "../../../services/sports-data/repository";
import { NbaDataProvider } from "../../../services/sports-data/providers/nba";
import { NflDataProvider } from "../../../services/sports-data/providers/nfl";
import { simulate } from "../../../services/sports-data/baseline";
import {
  capture,
  type Packet,
  type Action,
  type Sport,
  type Club,
} from "../../../services/sports-data/studio/evidence";
import type { Source } from "../../../services/sports-data/studio/workspace";
import { createSportsMatch } from "../src/icvs/sports/SportsService";
import { fingerprint } from "../../../services/sports-data/nfl-comparison";
export const stamp = (day: number, h = 0) =>
  new Date(Date.UTC(2099, 0, day, h)).toISOString();
const towns = ["Harbor", "Mesa"],
  codes = ["HBR", "MSA"];
export async function sources(db: D1Database) {
  const writer = new SportsDataWriteRepository(db);
  const days = [4, 9, 15, 22];
  await new NflDataProvider(writer).ingest({
    season: 2099,
    teams: towns.map((city, i) => ({
      externalId: codes[i],
      abbr: codes[i],
      city,
      nickname: ["Owls", "Lights"][i],
    })),
    games: days.map((d, i) => ({
      externalId: "desk" + d,
      homeTeamExternalId: codes[0],
      awayTeamExternalId: codes[1],
      kickoffIso: stamp(d),
      state: i === 3 ? "scheduled" : "final",
      homePoints: [17, 20, 28][i],
      awayPoints: [14, 24, 10][i],
    })),
    players: codes.map((teamExternalId, i) => ({
      externalId: "desk" + i,
      teamExternalId,
      name: ["Ari Blue", "Kit Stone"][i],
      pos: "QB",
      availability: "active",
    })),
    standings: [],
    injuries: [
      {
        externalId: "desk",
        playerExternalId: "desk1",
        teamExternalId: codes[1],
        designation: "Questionable",
        bodyPart: "synthetic",
        reportedAt: stamp(20),
      },
    ],
  });
  await new NbaDataProvider(writer).ingest({
    season: 2099,
    teams: towns.map((city, i) => ({
      teamId: codes[i],
      triCode: codes[i],
      city,
      name: ["Orbit", "Comets"][i],
    })),
    games: days.map((d, i) => ({
      gameId: "desk" + d,
      homeTeamId: codes[0],
      awayTeamId: codes[1],
      tipoffIso: stamp(d),
      statusText: i === 3 ? "scheduled" : "final",
      homeScore: [110, 101, 108][i],
      awayScore: [100, 105, 99][i],
    })),
    players: codes.map((teamId, i) => ({
      playerId: "desk" + i,
      teamId,
      fullName: ["Sam Quill", "Jo Fern"][i],
      position: "G",
      rosterStatus: "active",
    })),
    standings: [],
    injuries: [
      {
        injuryId: "desk",
        playerId: "desk1",
        teamId: codes[1],
        gameStatus: "Probable",
        reason: "synthetic",
        lastUpdated: stamp(20),
      },
    ],
  });
  const data: Source[] = [];
  for (const sport of ["NFL", "NBA"] as Sport[]) {
    const league = "league_" + sport.toLowerCase(),
      cutoff = stamp(21);
    const games = (
      await db
        .prepare(
          "SELECT * FROM sports_games WHERE league_id=? AND id LIKE ? ORDER BY game_date",
        )
        .bind(league, sport.toLowerCase() + "_desk%")
        .all<{
          id: string;
          game_date: string;
          home_team_id: string;
          away_team_id: string;
          home_score: number;
          away_score: number;
        }>()
    ).results;
    async function club(id: string): Promise<Club> {
      const name = await db
        .prepare(
          "SELECT city || ' ' || name AS label FROM sports_teams WHERE id=?",
        )
        .bind(id)
        .first<string>("label");
      if (!name) throw Error("Unknown club");
      const rows = (
        await db
          .prepare(
            "SELECT id,full_name as name,position,status FROM sports_players WHERE team_id=?",
          )
          .bind(id)
          .all<{ id: string; name: string; position: string; status: string }>()
      ).results;
      const players = await Promise.all(
        rows.map(async (p) => ({
          ...p,
          bulletins: (
            await db
              .prepare(
                "SELECT status,updated_at AS updated FROM sports_injuries WHERE player_id=? AND updated_at<=?",
              )
              .bind(p.id, cutoff)
              .all<{ status: string; updated: string }>()
          ).results,
        })),
      );
      return { id, name, players };
    }
    const target = games[3],
      home = await club(target.home_team_id),
      away = await club(target.away_team_id);
    const game = { sport, id: target.id, home, away, start: target.game_date };
    const runtime = await createSportsMatch({
      league: sport,
      homeTeam: home.name,
      awayTeam: away.name,
    });
    const packets: Packet[] = [],
      namespace = "fixture://desk/" + sport;
    for (const [index, team] of [home, away].entries())
      for (let n = 0; n < 3; n++) {
        const day = days[n],
          id = `${team.id}-prior-${n}`,
          rival = league + "-rival-" + (n === 2 ? index + 1 : 0);
        const action = (j: number, reverse: boolean): Action => {
          const strong = Boolean(index) === reverse,
            k = (j + n) % 4;
          return {
            kind:
              sport === "NFL"
                ? j % 2
                  ? "run"
                  : "pass"
                : j % 2
                  ? "three"
                  : "rim",
            pressure:
              sport === "NFL" && j % 2 === 0 ? k >= (strong ? 3 : 1) : null,
            yards: sport === "NFL" ? (k < (strong ? 3 : 1) ? 24 : 1) : null,
            made: sport === "NBA" ? k < (strong ? 3 : 1) : null,
            down: sport === "NFL" ? 2 : null,
            distance: sport === "NFL" ? 5 : null,
            zone: sport === "NFL" ? "midfield" : j % 2 ? "arc" : "paint",
            transition: k === 0,
            rebound: k === 2,
            foul: k === 1,
          };
        };
        packets.push({
          sport,
          game: id,
          team: team.id,
          rival,
          source: namespace + "/" + id,
          revision: 1,
          ended: stamp(day, 4),
          published: stamp(day, 5),
          observed: stamp(day, 6),
          ingested: stamp(day, 7),
          segments: Array.from({ length: 4 }, (_, j) => ({
            id: id + "#" + j,
            unit: team.players[0].id,
            period: j + 1,
            state: j < 2 ? "level" : "behind",
            points:
              (sport === "NBA" ? 22 : 0) + [0, 3, 7, 10][(j + n + index) % 4],
            allowed: (sport === "NBA" ? 22 : 0) + [3, 7, 0, 7][(j + index) % 4],
            plan: j !== index,
            turnover: j === index,
            opponentTurnover: j === 1 - index,
            drive: sport === "NFL" ? "drive" + j : null,
            possession: "pos" + j,
            attack: action(j, false),
            faced: action(j, true),
          })),
        });
      }
    const archive = await capture({
      scope: "SYNTHETIC",
      license: "fixture-only",
      namespace,
      version: "packet-v1",
      read: async () => packets,
    });
    const events = packets[0].segments.map((s, i) => ({
      game: packets[0].game,
      seq: i + 1,
      id: s.id,
      observed: packets[0].observed,
      points: [s.points, s.allowed] as [number, number],
      media: {
        source: namespace + "/mock-frames",
        fps: 24,
        frame: i * 240,
        reviewed: i % 2 === 0,
      },
    }));
    const trials = [];
    for (const [i, row] of games.slice(0, 3).entries())
      for (const seed of [42, 73]) {
        const neutral = simulate({ leagueId: league }, 10000, seed);
        trials.push({
          sport,
          game: row.id,
          teams: [home.id, away.id] as [string, string],
          model: neutral.algorithmVersion + " / " + seed,
          trainingEnd: stamp(1),
          issued: stamp(days[i] - 1),
          inputAsOf: stamp(1),
          start: row.game_date,
          settled: stamp(days[i], 6),
          forecastId: await fingerprint([row.id, seed, neutral]),
          resultId: await fingerprint(row),
          home: row.home_score,
          away: row.away_score,
          p: neutral.homeWinProbability,
        });
      }
    data.push({
      game,
      archive,
      cutoff,
      events,
      trials,
      split: stamp(2),
      runtime: {
        storage: runtime.storage,
        verified: runtime.verification.valid,
        id: runtime.game.id,
      },
    });
  }
  return data;
}
