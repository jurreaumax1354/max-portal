import { setup } from "./sports-pregame.fixture";
import { seedGeometry } from "./sports-geometry.fixture";
import { seedPanels } from "./sports-sicm.fixture";
import { at, enroll, event } from "./sports-matchup.fixture";
import { freezeMatchup, mapEvent, observe } from "../src/sports-matchup";
export async function seedPlatform(db: D1Database, origin: string) {
  await setup(db);
  await seedGeometry(db);
  await seedPanels(db);
  await db.batch([
    db.prepare(
      `INSERT INTO sports_teams(id,league_id,name,city,abbreviation) VALUES ('n1','league_nba','North','Synthetic','N1'),('n2','league_nba','South','Synthetic','N2')`,
    ),
    db
      .prepare(
        `INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,season,game_date) VALUES ('court','league_nba','n1','n2',2099,?)`,
      )
      .bind(at(24)),
  ]);
  const base = await enroll(db);
  const nba = await mapEvent(
    db,
    {
      ...event,
      leagueId: "league_nba",
      event: "court",
      homeTeamId: "n1",
      awayTeamId: "n2",
      reference: "fixture://court",
      raw: { synthetic: true, id: "court" },
    },
    "court",
  );
  for (const game of ["research", "court"]) {
    const basket = game === "court";
    const teams = basket ? ["n1", "n2"] : ["h", "a"];
    for (const [i, team] of teams.entries()) {
      const source = {
        ...base,
        team,
        game,
        receipt: basket ? nba.id : base.receipt,
        event: basket ? "court" : base.event,
      };
      async function add(
        category: typeof base.category,
        field: string,
        value: unknown,
        player: string | null = null,
        hour = 6,
      ) {
        await observe(db, {
          ...source,
          category,
          field,
          value,
          player,
          reference: `fixture://${game}/${team}/${field}/${player}/${hour}`,
          raw: { synthetic: true, value },
          published: at(hour),
          observed: at(hour + 1),
          ingested: at(hour + 2),
        });
      }
      if (basket) {
        await add("team", "identity", team);
        for (const [j, key] of [
          "plannedScreen",
          "usedScreen",
          "lateMake",
          "lateTurnover",
          "starterOut",
          "roleChange",
          "paintEntry",
          "paintAllowed",
          "lostBall",
          "forcedLoss",
          "extraThree",
          "perimeterAllowed",
        ].entries())
          await add(
            "stat",
            key,
            ["1110", "1011", "0100", "0010"][(i + j) % 4],
            null,
            i && j === 11 ? 12 : 6,
          );
      }
      for (const suffix of ["01", "02"])
        await add("roster", "member", true, team + "-" + suffix);
      await add("availability", "status", "pending", team + "-01");
      await add("availability", "status", "available", team + "-01", 12);
      const rows = [];
      for (let g = 0; g < 4; g++)
        for (const role of ["attack", "defense"])
          rows.push({
            game: `${team}-prior-${g}`,
            opponent: `${game}-rival-${g % 2}`,
            unit: `${team}-unit-${g < 2 ? 1 : 2}`,
            date: at(-24 * (g + 1)),
            context: basket ? "half court" : "third and five",
            player: team + (g < 2 ? "-01" : "-02"),
            role,
            n: 10,
            events: role === "defense" ? (i ? 1 : 7) + g : 2 + g,
          });
      await add("stat", "opportunities", rows, null, i ? 12 : 6);
    }
    for (const h of [10, 16]) {
      const s = await freezeMatchup(db, game, at(h));
      await db
        .prepare(
          `INSERT INTO sports_review_grants(id,tenant,subject,origin,snapshot,expires,monitor) VALUES (?,'lab','researcher',?,?,?,1)`,
        )
        .bind(game + h, origin, s.id, Date.now() + 86400000)
        .run();
    }
  }
}
