import { setup } from "./sports-pregame.fixture";
import { at, event } from "./sports-matchup.fixture";
import { snap } from "./sports-geometry.fixture";
import { fact } from "./sports-sicm.fixture";
import {
  mapEvent,
  observe,
  freezeMatchup,
  type ObservationInput,
} from "../src/sports-matchup";
import { comparisonEntry } from "../src/sports-comparison";
import { specification } from "../../../services/sports-data/sicm-research";

export async function comparisonFixtures(db: D1Database) {
  await setup(db);
  for (const id of [
    "north",
    "tide",
    "ridge",
    "vale",
    "unit-1",
    "unit-2",
    "unit-3",
    "unit-4",
    "unit-5",
    "unit-6",
  ])
    await db
      .prepare(
        `INSERT INTO sports_teams(id,league_id,name,city,abbreviation) VALUES(?1,'league_nfl',?1,'Synthetic',?1)`,
      )
      .bind(id)
      .run();
  async function catalog(
    game: string,
    home: string,
    away: string,
    hour: number,
    prior = false,
  ) {
    const season = prior ? 2098 : 2099;
    await db
      .prepare(
        `INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season) VALUES(?,'league_nfl',?,?,?,?)`,
      )
      .bind(game, home, away, at(hour), season)
      .run();
    return (
      await mapEvent(
        db,
        {
          ...event,
          homeTeamId: home,
          awayTeamId: away,
          neutral: game === "week-3",
          gameDate: at(hour),
          season,
          round: game,
          event: game,
          reference: "fixture://" + game,
          raw: { synthetic: true, game },
          published: at(hour - 40),
          observed: at(hour - 39),
          ingested: at(hour - 38),
        },
        game,
      )
    ).id;
  }
  const entries = [];
  const config = { seed: 42, trials: 1000, version: "nfl-panel-v1" } as const;
  for (const [i, opponent] of ["tide", "ridge", "vale"].entries()) {
    const game = `week-${i + 1}`,
      teams = i === 1 ? [opponent, "north"] : ["north", opponent];
    const receipt = await catalog(game, teams[0], teams[1], 24 + i * 168);
    const offset = i * 168;
    for (const team of teams) {
      const base: ObservationInput = {
        provider: event.provider,
        event: game,
        receipt,
        reference: `fixture://${game}/${team}`,
        game,
        team,
        player: null,
        category: "team",
        field: "identity",
        quality: "confirmed",
        raw: { synthetic: true, team },
        value: team,
        published: at(offset + 3),
        observed: at(offset + 4),
        ingested: at(offset + 5),
        validFrom: null,
        validUntil: null,
      };
      await observe(db, base);
      for (const [index, rule] of Object.values(
        specification(config.version).rules,
      ).entries())
        for (const field of [rule.left, rule.right]) {
          const bits =
            field === rule.left
              ? "1111"
              : ["1000", "1100", "1110", "1111"][
                  (i + index + (team === "north" ? 0 : 1)) % 4
                ];
          const o = fact(
            base,
            team,
            rule.category,
            field,
            bits,
            offset + (field === "allowedExplosivePlay" ? 12 : 6),
          );
          o.reference = `fixture://${game}/${team}/${field}`;
          if (field === "replacementChanged") o.quality = "reported";
          const value = {
            ...(o.value as object),
            priorGame: `panel-${game}-${team}`,
            ended: at(offset - 24),
          };
          await observe(db, {
            ...o,
            value,
            raw: { synthetic: true, value, team, field },
          });
        }
      const priorOpponent = `unit-${2 * i + teams.indexOf(team) + 1}`;
      const gameId = `prior-${game}-${team}`,
        eventReceipt = await catalog(
          gameId,
          team,
          priorOpponent,
          offset - 48,
          true,
        );
      const n = 6 + i * 2;
      const plays = Array.from({ length: 2 * n }, (_, j) => {
        const offense = j >= n,
          high = offense ? team !== "north" : team === "north";
        const p = snap(
          j,
          offense ? team : priorOpponent,
          offense ? priorOpponent : team,
        );
        p.down = 2;
        p.distance = 5;
        p.before = j % 2 ? [0, 7] : [7, 0];
        p.pressure = j % n < (high ? n - 2 : 2);
        p.yards = j % n < (high ? 4 : 2) ? 24 : 2;
        p.turnover = j % n < (high ? 2 : 0);
        return p;
      });
      const value = {
        synthetic: true,
        gameId,
        eventReceipt,
        ended: at(offset - 44),
        plays,
      };
      const hour = offset + (team === "north" ? 6 : 12);
      await observe(db, {
        ...base,
        category: "stat",
        field: "nfl-plays:" + gameId,
        reference: "fixture://plays/" + gameId,
        value,
        raw: value,
        published: at(hour),
        observed: at(hour + 1),
        ingested: at(hour + 2),
      });
    }
    const late = await freezeMatchup(db, game, at(offset + 16));
    entries.push(await comparisonEntry(db, late.id, config));
  }
  const early = await freezeMatchup(db, "week-1", at(10));
  entries.push(await comparisonEntry(db, early.id, config));
  entries.push(
    await comparisonEntry(db, entries[1].dossier.geometry.snapshotId, {
      ...config,
      version: "nfl-panel-v2",
      seed: 73,
    }),
  );
  return entries;
}
