/** Synthetic only. Corruption is confined to disposable local test databases. */
import type { Env } from "../src/types";
import {
  setup,
  forecast,
  abstain,
  observation,
  settle,
} from "./sports-pregame.fixture";
import {
  capturePregame,
  replayPregame,
  inspectEvidence,
} from "../src/sports-pregame";
import { bemaxCommandsApi } from "../src/routes/bemax-commands";
import { reconcileSports } from "../src/sports-reconciliation";
import * as history from "../../../services/sports-accuracy/history";
export const adapter = { ...history, inspectEvidence, reconcileSports };
export async function mixed(env: Env) {
  const db = env.DB;
  await setup(db);
  await capturePregame(env, abstain);
  await capturePregame(env, {
    ...forecast,
    id: "stale",
    observations: [{ ...observation, expiresAt: "2021-01-01T00:00:00.000Z" }],
  });
  await capturePregame(env, { ...forecast, id: "missing", observations: [] });
  for (const id of [
    "run",
    "pending",
    "lost",
    "bad-source",
    "bad-output",
    "wrong-game",
    "no-input",
  ])
    await capturePregame(env, { ...forecast, id });
  await replayPregame(db, "run");
  await settle(db);
  async function command(path: string, body: object) {
    const response = await bemaxCommandsApi(
      new Request("https://portal.test/api/bemax/commands/" + path, {
        method: "POST",
        headers: { Authorization: "Bearer synthetic-test-token" },
        body: JSON.stringify(body),
      }),
      env,
      adapter,
    );
    if (!response?.ok) throw Error(await response?.text());
    return response.json<{ proposalId: string }>();
  }
  for (const correction of ["legacy:research r2 3-7", "r2 r3 24-21"]) {
    const { proposalId } = await command("preview", {
      command: `correct sports result research ${correction} fixture://review Synthetic revision`,
    });
    await command("execute", { proposalId, confirmation: true });
  }
  // Simulate damaged historical storage, restoring all guards in the same transaction.
  const guards = (
    await db
      .prepare(
        `SELECT name,sql FROM sqlite_master WHERE name IN ('sports_pregame_no_update','sports_pregame_no_delete')`,
      )
      .all<{ name: string; sql: string }>()
  ).results;
  await db.batch([
    ...guards.map((g) => db.prepare(`DROP TRIGGER ${g.name}`)),
    db.prepare(`DELETE FROM sports_pregame_assessments WHERE id='lost'`),
    db.prepare(
      `UPDATE sports_pregame_assessments SET snapshot_hash=lower(hex(zeroblob(32))) WHERE id='bad-source'`,
    ),
    db.prepare(
      `UPDATE sports_pregame_assessments SET output_hash=lower(hex(zeroblob(32))) WHERE id='bad-output'`,
    ),
    db.prepare(
      `UPDATE sports_pregame_assessments SET game_id='fixture' WHERE id='wrong-game'`,
    ),
    db.prepare(
      `UPDATE sports_pregame_assessments SET input_json='{}' WHERE id='no-input'`,
    ),
    ...guards.map((g) => db.prepare(g.sql)),
  ]);
}
