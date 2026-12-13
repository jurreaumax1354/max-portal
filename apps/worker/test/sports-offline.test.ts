import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, expect, it } from "vitest";
import type { Env } from "../src/types";
import { acceptResult, assess, assessments, gradingHistory, replay } from "../src/sports-offline";
import { SportsAccuracyService } from "../../../services/sports-accuracy/service";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const db = bindings.DB;
const gameId = "fixture-game";
const kickoff = "2099-01-10T15:00:00.000Z";
const governor = new Request("https://portal.test", { headers: { Authorization: "Bearer synthetic-test-token" } });
const evidence = {
  gameId,
  source: "fixture://availability/v1",
  capturedAt: "2099-01-10T13:00:00.000Z",
  expiresAt: kickoff,
  payload: "synthetic roster A",
  sufficient: true,
};
const forecast = {
  id: "a",
  gameId,
  createdAt: "2099-01-10T14:00:00.000Z",
  evidence,
  decision: "fixture-forecast" as const,
  seed: 123,
  runs: 10000,
};
const original = {
  id: "r1",
  gameId,
  status: "final" as const,
  homeScore: 21,
  awayScore: 7,
  reportedAt: "2099-01-10T18:00:00.000Z",
  acceptedAt: "2099-01-10T18:01:00.000Z",
  source: "fixture://official/v1",
};
const corrected = {
  ...original,
  id: "r2",
  homeScore: 3,
  reportedAt: "2099-01-10T19:00:00.000Z",
  acceptedAt: "2099-01-10T19:01:00.000Z",
  source: "fixture://official/v2",
};
const correction = { previousId: original.id, reason: "Synthetic score amendment", confirmed: true };

// Fixture-only DDL: deliberately outside the deployable migration chain.
beforeEach(async () => {
  await reset();
  await applyD1Migrations(db, bindings.TEST_MIGRATIONS);
  await db.batch([
    db.prepare(
      "INSERT INTO sports_teams(id,league_id,name,city,abbreviation) VALUES('h','league_nfl','Home','Test','H'),('a','league_nfl','Away','Test','A')",
    ),
    db
      .prepare(
        "INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season) VALUES(?,'league_nfl','h','a',?,2099)",
      )
      .bind(gameId, kickoff),
    db.prepare(
      `CREATE TABLE offline_assessments(id TEXT PRIMARY KEY, game_id TEXT NOT NULL REFERENCES sports_games(id), record TEXT NOT NULL)`,
    ),
    db.prepare(`CREATE TABLE offline_results(id TEXT PRIMARY KEY, game_id TEXT NOT NULL REFERENCES sports_games(id),
      revision INTEGER NOT NULL, previous_id TEXT UNIQUE REFERENCES offline_results(id), assessment_count INTEGER NOT NULL,
      record TEXT NOT NULL, UNIQUE(game_id,revision))`),
    db.prepare(`CREATE TABLE offline_grades(result_id TEXT REFERENCES offline_results(id), assessment_id TEXT REFERENCES offline_assessments(id),
      grade TEXT NOT NULL, PRIMARY KEY(result_id,assessment_id))`),
    db.prepare(`CREATE TRIGGER freeze_assessments BEFORE INSERT ON offline_assessments
      WHEN EXISTS(SELECT 1 FROM offline_results WHERE game_id=NEW.game_id) BEGIN SELECT RAISE(ABORT,'Already settled'); END`),
    db.prepare(`CREATE TRIGGER check_snapshot BEFORE INSERT ON offline_results
      WHEN NEW.assessment_count != (SELECT COUNT(*) FROM offline_assessments WHERE game_id=NEW.game_id)
      BEGIN SELECT RAISE(ABORT,'Assessment set changed'); END`),
    ...["offline_assessments", "offline_results", "offline_grades"].flatMap((table) =>
      ["UPDATE", "DELETE"].map((op) =>
        db.prepare(
          `CREATE TRIGGER ${table}_${op} BEFORE ${op} ON ${table} BEGIN SELECT RAISE(ABORT,'Immutable'); END`,
        ),
      ),
    ),
  ]);
});

it("retains original evidence across a later assessment, including provenance and game identity", async () => {
  const input = structuredClone(forecast);
  const first = await assess(db, input);
  input.evidence.payload = "synthetic roster B";
  input.evidence.source = "fixture://availability/v2";
  await assess(db, { ...input, id: "b", createdAt: "2099-01-10T14:30:00.000Z" });
  const history = await assessments(db, gameId);
  expect(history[0]).toEqual(first);
  expect(history[0].snapshot).toMatchObject({
    gameId,
    evidence,
    kickoff,
    homeTeamId: "h",
    awayTeamId: "a",
    origin: "synthetic-fixture",
  });
  expect(history[1].snapshot.evidenceHash).not.toEqual(history[0].snapshot.evidenceHash);
  await expect(assess(db, input)).rejects.toThrow();
  await expect(db.prepare("UPDATE offline_assessments SET record='{}'").run()).rejects.toThrow(/Immutable/);
});

it.each([
  ["Missing", null],
  ["Stale", { ...evidence, expiresAt: forecast.createdAt }],
  ["Incomplete", { ...evidence, payload: "" }],
  ["Incomplete", { ...evidence, gameId: "another-game" }],
  ["Insufficient", { ...evidence, sufficient: false }],
  ["unavailable", { ...evidence, capturedAt: kickoff }],
] as const)("abstains for %s evidence", async (reason, value) => {
  const entry = await assess(db, { ...forecast, evidence: value });
  expect(entry).toMatchObject({ decision: "abstain", reason: expect.stringContaining(reason) });
  expect(entry).not.toHaveProperty("simulation");
  await expect(replay(entry)).rejects.toThrow(/abstention/);
  await expect(acceptResult(bindings, governor, original)).rejects.toThrow(/No fixture forecasts/);
});

it("honors explicit abstention even with sufficient evidence and rejects kickoff or later", async () => {
  const reason = "Research only";
  await assess(db, { ...forecast, decision: "abstain", reason });
  expect(await assessments(db, gameId)).toMatchObject([{ decision: "abstain", reason }]);
  await expect(assess(db, { ...forecast, id: "late", createdAt: kickoff })).rejects.toThrow(/pregame/);
});

it("replays stored inputs without mutation, detects altered data and varies by seed", async () => {
  await assess(db, forecast);
  const [first] = await assessments(db, gameId);
  if (first.decision !== "fixture-forecast") throw new Error("Missing fixture forecast");
  const before = structuredClone(first);
  expect(first.simulation.inputs).toMatchObject({
    assessmentId: first.snapshot.id,
    snapshotHash: first.snapshotHash,
    seed: 123,
    runs: 10000,
    version: "neutral-baseline-v1",
    leagueId: "league_nfl",
  });
  // Golden digest from the pre-extraction Worker at c1694b6, not from the replay function.
  expect(first.simulation.outputHash).toBe("80974d2fb6038dcdad59215339465df7603c4b646bc4ff36145613b6f0386c20");
  expect(first.simulation.inputHash).toMatch(/^[0-9a-f]{64}$/);
  expect(first.simulation.limitations).toContain("uncalibrated");
  expect(await replay(first)).toEqual(first.simulation.output);
  expect(first).toEqual(before);
  expect(await assessments(db, gameId)).toEqual([before]);
  const other = await assess(db, { ...forecast, id: "b", seed: 124 });
  expect(await replay(other)).not.toEqual(first.simulation.output);
  first.simulation.inputs.version = "unknown";
  await expect(replay(first)).rejects.toThrow(/provenance/);
  first.simulation.inputs.version = before.simulation.inputs.version;
  first.simulation.output.projectedTotal++;
  await expect(replay(first)).rejects.toThrow(/output/);
  before.snapshot.evidence!.payload = "tampered";
  await expect(replay(before)).rejects.toThrow(/provenance/);
});

async function settle() {
  await assess(db, forecast);
  await assess(db, { ...forecast, id: "b", seed: 124 });
  await assess(db, { ...forecast, id: "c", decision: "abstain", reason: "Not eligible" });
  await acceptResult(bindings, governor, original);
  return gradingHistory(db, gameId);
}

it("keeps every grade linked to its assessment and result through successive amendments and retries", async () => {
  const initial = await settle();
  expect(initial.current?.grades).toHaveLength(2);
  expect(initial.current?.grades[0]).toMatchObject({ assessmentId: "a", resultId: "r1", winCorrect: true });
  await acceptResult(bindings, governor, corrected, correction);
  const second = await gradingHistory(db, gameId);
  expect(second.events[0]).toEqual(initial.current);
  expect(second.current?.result).toMatchObject({
    ...corrected,
    actor: "governor",
    reason: correction.reason,
    previousId: "r1",
  });
  expect(second.current?.grades[0]).toMatchObject({
    assessmentId: "a",
    resultId: "r2",
    winCorrect: false,
    gradedAt: corrected.acceptedAt,
  });
  const third = { ...corrected, id: "r3", awayScore: 3, acceptedAt: "2099-01-10T20:00:00.000Z" };
  await expect(acceptResult(bindings, governor, third, correction)).rejects.toThrow(/current result/);
  await acceptResult(bindings, governor, third, { ...correction, previousId: "r2" });
  await acceptResult(bindings, governor, corrected, correction);
  const history = await gradingHistory(db, gameId);
  expect(history.events.slice(0, 2)).toEqual(second.events);
  expect(history.events).toHaveLength(3);
  expect(history.current?.result).toMatchObject({ id: "r3", previousId: "r2", revision: 3 });
  await expect(db.prepare("DELETE FROM offline_grades").run()).rejects.toThrow(/Immutable/);
  await expect(db.prepare("UPDATE offline_results SET record='{}'").run()).rejects.toThrow(/Immutable/);
  await expect(assess(db, { ...forecast, id: "backdated" })).rejects.toThrow(/Already settled/);
});

it("rejects ordinary replacement, conflicting IDs, missing confirmation, invalid finals and unauthorized corrections", async () => {
  const initial = await settle();
  for (const token of ["", "synthetic-operator-token"]) {
    const request = new Request("https://portal.test", { headers: { Authorization: `Bearer ${token}` } });
    await expect(acceptResult(bindings, request, corrected, correction)).rejects.toThrow(/Governor/);
  }
  await expect(acceptResult(bindings, governor, corrected)).rejects.toThrow(/current result/);
  await expect(acceptResult(bindings, governor, { ...corrected, id: original.id }, correction)).rejects.toThrow(
    /Conflicting/,
  );
  await expect(acceptResult(bindings, governor, corrected, { ...correction, confirmed: false })).rejects.toThrow(
    /Confirmed/,
  );
  await expect(acceptResult(bindings, governor, corrected, { ...correction, reason: " " })).rejects.toThrow(
    /reason/,
  );
  await expect(acceptResult(bindings, governor, { ...corrected, awayScore: -1 }, correction)).rejects.toThrow(
    /Invalid/,
  );
  expect(await gradingHistory(db, gameId)).toEqual(initial);
});

it("rejects backdated corrections and prevents two successors of the same grade", async () => {
  await settle();
  await expect(
    acceptResult(
      bindings,
      governor,
      { ...corrected, reportedAt: original.reportedAt, acceptedAt: original.acceptedAt },
      correction,
    ),
  ).rejects.toThrow(/Out-of-order/);
  const attempts = await Promise.allSettled([
    acceptResult(bindings, governor, corrected, correction),
    acceptResult(bindings, governor, { ...corrected, id: "competing", awayScore: 8 }, correction),
  ]);
  expect(attempts.filter((attempt) => attempt.status === "fulfilled")).toHaveLength(1);
  const history = await gradingHistory(db, gameId);
  expect(history.events).toHaveLength(2);
  expect(history.current?.grades).toHaveLength(2);
});

it("rolls back the result and first grade when the second grade fails", async () => {
  const initial = await settle();
  await db
    .prepare(
      `CREATE TRIGGER fail_second BEFORE INSERT ON offline_grades WHEN NEW.result_id='r2' AND NEW.assessment_id='b'
    BEGIN SELECT RAISE(ABORT,'Injected grading failure'); END`,
    )
    .run();
  await expect(acceptResult(bindings, governor, corrected, correction)).rejects.toThrow(
    /Injected grading failure/,
  );
  expect(await db.prepare("SELECT COUNT(*) FROM offline_results WHERE id='r2'").first("COUNT(*)")).toBe(0);
  expect(await db.prepare("SELECT COUNT(*) FROM offline_grades WHERE result_id='r2'").first("COUNT(*)")).toBe(0);
  expect(await gradingHistory(db, gameId)).toEqual(initial);
});

it("ordinary Worker settlement never overwrites the stored grade when the catalog score changes", async () => {
  await db
    .prepare(
      `INSERT INTO sports_predictions(id,game_id,model_version,version_number,home_win_probability,away_win_probability,
    projected_spread,projected_total,projected_home_score,projected_away_score,confidence,created_at)
    VALUES('fixture-prediction',?,'neutral-fixture',1,0.6,0.4,-3,45,24,21,0.55,?)`,
    )
    .bind(gameId, forecast.createdAt)
    .run();
  await db
    .prepare("UPDATE sports_games SET status='final',home_score=21,away_score=7 WHERE id=?")
    .bind(gameId)
    .run();
  const service = new SportsAccuracyService(db);
  expect(await service.settleGame(gameId)).toHaveLength(1);
  const read = () => db.prepare("SELECT * FROM sports_accuracy WHERE game_id=?").bind(gameId).all();
  const before = await read();
  await db.prepare("UPDATE sports_games SET home_score=3 WHERE id=?").bind(gameId).run();
  expect(await service.settleGame(gameId)).toEqual([]);
  expect((await read()).results).toEqual(before.results);
});
