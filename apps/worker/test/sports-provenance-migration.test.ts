import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { expect, it } from "vitest";
import type { Env } from "../src/types";

it("preserves an existing game with unknown provenance during migration", async () => {
  const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS.filter(migration => !migration.name.startsWith("0061_") && !migration.name.startsWith("0062_")));
  await bindings.DB.batch([
    bindings.DB.prepare("INSERT INTO sports_teams(id,league_id,name,city,abbreviation) VALUES('old_h','league_nfl','Home','Old','OH'),('old_a','league_nfl','Away','Old','OA')"),
    bindings.DB.prepare("INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season,status,home_score,away_score) VALUES('old_game','league_nfl','old_h','old_a','2026-01-01T00:00:00Z',2026,'final',21,14)"),
  ]);
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  const row = await bindings.DB.prepare("SELECT id,status,home_score,away_score,source_id,source_event_id,source_updated_at,ingested_at,last_ingested_at FROM sports_games WHERE id='old_game'").first();
  expect(row).toMatchObject({ id: "old_game", status: "final", home_score: 21, away_score: 14, source_id: null, source_event_id: null, source_updated_at: null, ingested_at: null, last_ingested_at: null });
});
