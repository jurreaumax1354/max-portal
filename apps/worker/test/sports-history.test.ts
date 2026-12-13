import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, expect, it } from "vitest";
import { bemaxCommandsApi } from "../src/routes/bemax-commands";
import { sportsApi } from "../src/routes/sports";
import type { Env } from "../src/types";
import * as ledger from "../../../services/sports-accuracy/history";
import { SportsAccuracyService } from "../../../services/sports-accuracy/service";
import { buildMissionControlV2Telemetry } from "../../../services/sports-v2/telemetry";
import { amend, seedLegacyGame } from "./sports-history.fixture";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const db = bindings.DB;
const governor = "synthetic-test-token";
const operator = "synthetic-operator-token";
function command(path: string, body: object, token = governor, local = true) {
  return bemaxCommandsApi(
    new Request(`https://portal.test/api/bemax/commands/${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
    bindings,
    local ? ledger : undefined,
  ).then((r) => r!);
}
const execute = (proposalId: string, confirmation = true, token = governor) =>
  command("execute", { proposalId, confirmation }, token);
async function preview(text = amend) {
  const response = await command("preview", { command: text });
  expect(response.status).toBe(201);
  return (await response.json<{ proposalId: string }>()).proposalId;
}
async function portal(path: string) {
  const response = await sportsApi(new Request(`https://portal.test/api/sports/${path}`), bindings);
  expect(response?.status).toBe(200);
  return response!.json();
}
const originals = async () => (await db.prepare("SELECT * FROM sports_accuracy ORDER BY id").all()).results;
const history = () => ledger.resultHistory(db, "fixture");
const backfill = () => ledger.backfillGrades(db, "fixture");
const upgrade = () => applyD1Migrations(db, bindings.TEST_MIGRATIONS);
beforeEach(async () => {
  await reset();
  await applyD1Migrations(
    db,
    bindings.TEST_MIGRATIONS.filter((m) => m.name < "0053_"),
  );
  await seedLegacyGame(db);
});

it("upgrades already graded games without changing source records or their original timestamps", async () => {
  const old = await originals();
  const accuracy = await portal("accuracy");
  await upgrade();
  expect(await originals()).toEqual(old);
  expect(await portal("accuracy")).toEqual(accuracy);
  expect((await history()).history).toEqual([]);
  expect(await backfill()).toEqual({
    gameId: "fixture",
    status: "imported",
    count: 2,
    originalIds: old.map((row) => row.id),
  });
  expect(await backfill()).toMatchObject({ status: "already-imported", count: 2 });
  const imported = await history();
  expect(imported.current).toEqual(imported.original);
  expect(imported.history).toHaveLength(2);
  for (const [i, row] of imported.original.entries())
    expect(row).toMatchObject({
      origin: "legacy-backfill",
      source: "sports_accuracy",
      actor_id: null,
      proposal_id: null,
      original_accuracy_id: old[i].id,
      graded_at: old[i].settled_at,
      brier_score: old[i].brier_score,
    });
  expect(await originals()).toEqual(old);
});

it("rejects duplicate version grades and quarantines conflicting legacy scores without dropping their readings", async () => {
  await upgrade();
  await expect(
    db
      .prepare(
        `INSERT INTO sports_accuracy SELECT 'duplicate',prediction_id,prediction_version_id,game_id,home_team_id,away_team_id,
    model_version,predicted_home_win_prob,predicted_spread,predicted_total,confidence,actual_home_score,actual_away_score,win_correct,spread_error,
    spread_accurate,total_error,total_accurate,brier_score,settled_at,spread_clv,total_clv,prob_clv FROM sports_accuracy LIMIT 1`,
      )
      .run(),
  ).rejects.toThrow(/UNIQUE/);
  await db.prepare("UPDATE sports_accuracy SET actual_home_score=99 WHERE prediction_id='p1'").run();
  const old = await originals();
  expect(await backfill()).toMatchObject({ status: "conflict", count: 2 });
  expect((await history()).current).toEqual([]);
  expect(await portal("accuracy")).toMatchObject({ sampleSize: 2 });
  expect(await originals()).toEqual(old);
});

it("permits only explicit confirmation by the proposing Governor in the isolated adapter", async () => {
  await upgrade();
  await backfill();
  expect((await command("preview", { command: amend }, operator)).status).toBe(403);
  expect((await command("preview", { command: amend }, governor, false)).status).toBe(400);
  const id = await preview();
  expect((await execute(id, false)).status).toBe(400);
  expect((await command("execute", { proposalId: id })).status).toBe(400);
  expect((await execute(id, true, operator)).status).toBe(403);
  expect((await execute(id, true, "synthetic-second-governor-token")).status).toBe(404);
  expect((await command("execute", { proposalId: id, confirmation: true }, governor, false)).status).toBe(409);
  expect((await history()).corrected).toBe(false);
});

it("links prior grades and confirmed receipts across corrections, retaining original and current projections", async () => {
  await upgrade();
  await backfill();
  const old = await originals();
  const before = await history();
  const id = await preview();
  const response = await execute(id);
  expect(response.status).toBe(200);
  const second = await history();
  expect(second.original).toEqual(before.original);
  expect(second.current[0]).toMatchObject({
    id: "r2",
    game_id: "fixture",
    previous_result_id: "legacy:fixture",
    previous_id: "legacy:fixture",
    original_accuracy_id: old[0].id,
    proposal_id: id,
    actor_id: "governor",
    confirmation_id: expect.any(String),
    confirmed_at: expect.any(String),
    input_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
    reason: "Scoring amendment",
    source: "fixture://result/v2",
    win_correct: 0,
    brier_score: 0.36,
  });
  const third = await preview("correct sports result fixture r2 r3 24-21 fixture://result/v3 Score review");
  expect((await execute(third)).status).toBe(200);
  expect(await (await execute(id)).json()).toMatchObject({ replayed: true, result: { body: { resultId: "r2" } } });
  const last = await history();
  expect(last.history.slice(0, 4)).toEqual(second.history);
  expect(last.history).toHaveLength(6);
  expect(last.current[0]).toMatchObject({ id: "r3", previous_result_id: "r2", win_correct: 1 });
  expect(await new SportsAccuracyService(db).settleGame("fixture")).toEqual([]);
  expect(await originals()).toEqual(old);
  expect(await backfill()).toMatchObject({ status: "already-imported" });
  expect(
    await db
      .prepare("PRAGMA foreign_key_check")
      .all()
      .then((r) => r.results),
  ).toEqual([]);
  for (const table of ["sports_grade_revisions", "sports_result_revisions"]) {
    await expect(db.prepare(`DELETE FROM ${table}`).run()).rejects.toThrow(/Immutable/);
    await expect(db.prepare(`UPDATE ${table} SET rowid=rowid`).run()).rejects.toThrow(/Immutable/);
  }
});

it("allows one concurrent successor and rejects the stale preview", async () => {
  await upgrade();
  await backfill();
  const ids = await Promise.all([
    preview(),
    preview(amend.replace("r2", "r3")),
    preview(amend.replace("r2", "r4")),
  ]);
  const responses = await Promise.all([execute(ids[0]), execute(ids[1])]);
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await execute(ids[2])).status).toBe(409);
  expect((await history()).history).toHaveLength(4);
});

it.each(["sports_result_revisions", "sports_grade_revisions", "bemax_command_events"])(
  "rolls back the complete batch at %s and permits retry",
  async (table) => {
    await upgrade();
    await backfill();
    const old = await history();
    const id = await preview();
    const when =
      table === "sports_grade_revisions"
        ? "WHEN NEW.prediction_version_id='pred_version_p2'"
        : table === "bemax_command_events"
          ? "WHEN NEW.event_type='completed'"
          : "";
    await db
      .prepare(
        `CREATE TRIGGER injected BEFORE INSERT ON ${table} ${when} BEGIN SELECT RAISE(ABORT,'fixture failure'); END`,
      )
      .run();
    const error = await execute(id);
    expect(error.status).toBe(409);
    expect(await error.text()).toContain("fixture failure");
    expect(await history()).toEqual(old);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM sports_result_revisions").first("n")).toBe(1);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM sports_grade_revisions").first("n")).toBe(2);
    expect(
      await db.prepare("SELECT status FROM bemax_command_proposals WHERE id=?").bind(id).first("status"),
    ).toBe("pending");
    expect(
      await db
        .prepare("SELECT event_type FROM bemax_command_events WHERE proposal_id=?")
        .bind(id)
        .all()
        .then((r) => r.results),
    ).toEqual([{ event_type: "proposed" }]);
    await db.prepare("DROP TRIGGER injected").run();
    expect((await execute(id)).status).toBe(200);
  },
);

it("reports only the latest grades in Portal, BEEMAX and telemetry, leaving prediction retrieval unchanged", async () => {
  await upgrade();
  await backfill();
  const predictions = await portal("history?gameId=fixture");
  expect(await portal("accuracy")).toMatchObject({ sampleSize: 2, winAccuracy: 1 });
  expect((await execute(await preview())).status).toBe(200);
  const expected = { sampleSize: 2, winAccuracy: 0, meanBrierScore: 0.425 };
  for (const path of ["accuracy", "accuracy/model?modelVersion=synthetic", "accuracy/team/h", "operations"]) {
    const body = await portal(path);
    expect(body).toMatchObject(
      path === "operations"
        ? { accuracy: expected }
        : path.includes("/model") || path.includes("/team")
          ? { metrics: expected }
          : expected,
    );
  }
  expect(await portal("history?gameId=fixture")).toEqual(predictions);
  expect(await (await command("preview", { command: "show sports accuracy" })).json()).toMatchObject(expected);
  expect(await (await command("preview", { command: "show sports grades fixture" })).json()).toEqual(
    await history(),
  );
  const telemetry = await buildMissionControlV2Telemetry(db);
  expect(telemetry.leaderboard[0]).toMatchObject({ settledCount: 2, winRate: 0, avgBrierScore: 0.425 });
});

it("retains WP003 seeded Worker prediction linkage when a new settlement enters the ledger", async () => {
  await upgrade();
  await db
    .prepare(
      `INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season)
    VALUES('newgame','league_nfl','h','a','2099-01-02T00:00:00.000Z',2099)`,
    )
    .run();
  const response = await sportsApi(
    new Request("https://portal.test/api/sports/predict", {
      method: "POST",
      body: JSON.stringify({ gameId: "newgame", seed: 123 }),
    }),
    bindings,
  );
  const prediction = await response!.json<{ id: string; simulationId: string; homeWinProbability: number }>();
  expect(prediction.homeWinProbability).toBe(0.5961);
  await db.prepare("UPDATE sports_games SET status='final',home_score=21,away_score=7 WHERE id='newgame'").run();
  await new SportsAccuracyService(db).settleGame("newgame");
  expect(await ledger.backfillGrades(db, "newgame")).toMatchObject({ status: "imported", count: 1 });
  const id = await preview("correct sports result newgame legacy:newgame result2 3-7 fixture://new Correct score");
  expect((await execute(id)).status).toBe(200);
  const report = await ledger.resultHistory(db, "newgame");
  expect(report.current[0]).toMatchObject({
    prediction_id: prediction.id,
    simulation_id: prediction.simulationId,
    win_correct: 0,
  });
  expect(report.original[0]).toMatchObject({
    prediction_id: prediction.id,
    simulation_id: prediction.simulationId,
    win_correct: 1,
  });
});

it("rolls back incomplete imports, protects accepted originals and detects ambiguous historical inputs", async () => {
  await upgrade();
  await db
    .prepare(
      `CREATE TRIGGER fail_import BEFORE INSERT ON sports_grade_revisions WHEN NEW.prediction_version_id='pred_version_p2'
      BEGIN SELECT RAISE(ABORT,'failed import'); END`,
    )
    .run();
  await expect(backfill()).rejects.toThrow(/failed import/);
  expect(await db.prepare("SELECT COUNT(*) AS n FROM sports_result_revisions").first("n")).toBe(0);
  await db.prepare("DROP TRIGGER fail_import").run();
  await db.prepare("UPDATE sports_accuracy SET predicted_total=42 WHERE prediction_id='p1'").run();
  expect(await backfill()).toMatchObject({ status: "conflict" });
  await db.prepare("UPDATE sports_accuracy SET predicted_total=45 WHERE prediction_id='p1'").run();
  expect(await backfill()).toMatchObject({ status: "imported" });
  await expect(db.prepare("UPDATE sports_accuracy SET brier_score=0").run()).rejects.toThrow(/Immutable original/);
  expect(
    await db
      .prepare("SELECT COUNT(*) AS n FROM sports_governance_log WHERE event_type='result.legacy-backfill'")
      .first("n"),
  ).toBe(1);
});
