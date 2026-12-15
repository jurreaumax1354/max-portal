import { setup } from "./sports-pregame.fixture";
import { seedPanels } from "./sports-sicm.fixture";
import { at } from "./sports-matchup.fixture";
import { snap, packetFor } from "./sports-geometry.fixture";
import { freezeMatchup, observe } from "../src/sports-matchup";

export async function seedDossier(db: D1Database) {
  await setup(db);
  const base = await seedPanels(db);
  for (const team of ["h", "a"]) {
    const other = team + "x";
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
      .bind("prior-" + team, team, other, at(-48))
      .run();
    const plays = Array.from({ length: 16 }, (_, i) => {
      const offense = i >= 8,
        high = offense ? team === "a" : team === "h";
      const p = snap(i, offense ? team : other, offense ? other : team);
      p.down = 2;
      p.distance = 5;
      // Unequal score-state mixtures make substitution of raw rates detectable.
      p.before = i % 8 < (high ? 6 : 2) ? [0, 7] : [7, 0];
      p.pressure = i % 8 < (high ? 6 : 1);
      p.turnover = i % 8 < (high ? 2 : 0);
      p.yards = i % 8 < (high ? 4 : 1) ? 21 : 1;
      return p;
    });
    await observe(
      db,
      await packetFor(db, base, team, plays, team === "a" ? 12 : 6),
    );
  }
  const ids = [];
  for (const hour of [10, 16])
    ids.push((await freezeMatchup(db, "research", at(hour))).id);
  return ids;
}
