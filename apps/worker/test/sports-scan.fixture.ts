import type { Env } from "../src/types";
import { adapter } from "./sports-reconciliation.fixture";
import { abstain, forecast } from "./sports-pregame.fixture";
import { capturePregame, replayPregame } from "../src/sports-pregame";
import { SportsAccuracyService } from "../../../services/sports-accuracy/service";
import { bemaxCommandsApi } from "../src/routes/bemax-commands";
import {
  publishedPage,
  advanceScan,
  checkpoint,
  pauseScan,
  startScan,
} from "../src/sports-scan";
export async function command(
  env: Env,
  body: object,
  token = "synthetic-test-token",
) {
  return (await bemaxCommandsApi(
    new Request(
      "https://portal.test/api/bemax/commands/" +
        ("command" in body ? "preview" : "execute"),
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      },
    ),
    env,
    { ...adapter, publishedPage },
  ))!;
}
export async function proposal(
  env: Env,
  game: string,
  previous: string,
  id: string,
) {
  const response = await command(env, {
    command: `correct sports result ${game} ${previous} ${id} 3-7 fixture://wp007 Synthetic review`,
  });
  if (response.status !== 201) throw Error(await response.text());
  return (await response.json<{ proposalId: string }>()).proposalId;
}
// Fixed scenarios, scores, seeds and counts. Keep real Worker UUIDs and authorization timestamps.
export async function expand(env: Env, i: number) {
  const db = env.DB,
    gameId = `synthetic-${i}`;
  await db
    .prepare(
      `INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season) VALUES(?,'league_nfl','h','a','2099-02-01T00:00:00.000Z',2099)`,
    )
    .bind(gameId)
    .run();
  const id = `sample-${i}`;
  await capturePregame(env, {
    ...forecast,
    id,
    gameId,
    seed: i + 1,
    observations: forecast.observations.map((o) => ({ ...o, gameId })),
  });
  await replayPregame(db, id);
  await capturePregame(env, {
    ...abstain,
    id: `skip-${i}`,
    gameId,
    observations: [],
  });
  await db
    .prepare(
      `UPDATE sports_games SET status='final',home_score=21,away_score=7 WHERE id=?`,
    )
    .bind(gameId)
    .run();
  await new SportsAccuracyService(db).settleGame(gameId);
  await adapter.backfillGrades(db, gameId);
  if (i % 4 === 0) {
    const proposalId = await proposal(
      env,
      gameId,
      `legacy:${gameId}`,
      `review-${i}`,
    );
    const result = await command(env, { proposalId, confirmation: true });
    if (!result.ok) throw Error(await result.text());
  }
}
export async function exercise(env: Env, extra: number, size: number) {
  const db = env.DB;
  const names = (
    await db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type='table' AND (name GLOB 'sports_*' OR name GLOB 'bemax_command_*') ORDER BY name`,
      )
      .all<{ name: string }>()
  ).results;
  const sizes = await db.batch<{ n: number }>(
    names.map(({ name }) => db.prepare(`SELECT COUNT(*) AS n FROM "${name}"`)),
  );
  const started = Date.now();
  let run = await startScan(db, size),
    steps = 1,
    resumes = 0;
  while (run.status !== "published") {
    if (run.status === "failed" || steps > 140)
      throw Error(run.reason ?? "step limit");
    if (run.pages === 1 && !resumes) {
      await pauseScan(db, run.id);
      run = await checkpoint(db, run.id);
      steps++;
      resumes++;
    }
    run = await advanceScan(db, run.id, run.checksum);
    steps++;
  }
  const ms = Date.now() - started;
  const stats = await db
    .prepare(
      `SELECT coalesce(sum(length(cast(records AS blob))),0) bytes, max(json_array_length(records)) peak FROM scan_pages WHERE run=?`,
    )
    .bind(run.id)
    .first();
  return {
    extra,
    size,
    source: sizes.reduce((n, t) => n + t.results[0].n, 0),
    tables: Object.fromEntries(
      names.map(({ name }, i) => [name, sizes[i].results[0].n]),
    ),
    ms,
    steps,
    resumes,
    stats,
    run,
  };
}
