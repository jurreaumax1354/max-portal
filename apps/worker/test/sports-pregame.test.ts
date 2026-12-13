import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, expect, it } from "vitest";
import type { Env } from "../src/types";
import {
  capturePregame,
  inspectEvidence,
  replayPregame,
  canonical,
} from "../src/sports-pregame";
import { sha256 } from "../src/access";
import { bemaxCommandsApi } from "../src/routes/bemax-commands";
import { sportsApi } from "../src/routes/sports";
import * as ledger from "../../../services/sports-accuracy/history";
import {
  observation,
  forecast,
  abstain,
  setup,
  settle,
} from "./sports-pregame.fixture";
const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const db = bindings.DB;
const read = (id = "run") => inspectEvidence(db, id);
const capture = (input: Parameters<typeof capturePregame>[1] = forecast) =>
  capturePregame(bindings, input);
const count = (table: string) =>
  db.prepare(`SELECT count(*) AS n FROM ${table}`).first("n");
const golden =
  "80974d2fb6038dcdad59215339465df7603c4b646bc4ff36145613b6f0386c20";
beforeEach(async () => {
  await reset();
  await applyD1Migrations(
    db,
    bindings.TEST_MIGRATIONS.filter((m) => m.name < "0054_"),
  );
  await setup(db);
  const original = await ledger.resultHistory(db, "fixture");
  await applyD1Migrations(db, bindings.TEST_MIGRATIONS);
  expect(await ledger.resultHistory(db, "fixture")).toEqual(original);
});
it("preserves multiple sources and reproduces the WP003 reference without mutable game data", async () => {
  await capture();
  const before = await read();
  expect(before.complete).toBe(false);
  expect(before.snapshot.observations.map((o) => o.observation)).toEqual(
    forecast.observations,
  );
  expect(before.snapshot.observations[0].fingerprint).toBe(
    await sha256(canonical({ ...observation, payload: { a: 1, b: 2 } })),
  );
  expect(before.simulation).toMatchObject({
    input: {
      version: "neutral-baseline-v1",
      seed: 123,
      runs: 10000,
      leagueId: "league_nfl",
    },
    outputHash: golden,
  });
  await capture({
    ...forecast,
    id: "later",
    seed: 321,
    observations: [{ ...observation, payload: { changed: true } }],
  });
  await db
    .prepare("UPDATE sports_games SET season=2100 WHERE id='research'")
    .run();
  const first = await replayPregame(db, "run");
  expect(first).toMatchObject({ status: "verified", computed_hash: golden });
  expect(await replayPregame(db, "run")).toEqual(first);
  expect(await count("sports_replay_verifications")).toBe(1);
  expect(await read()).toEqual({ ...before, replay: first });
  expect((await read("later")).simulation?.outputHash).not.toBe(golden);
  for (const table of [
    "sports_pregame_assessments",
    "sports_replay_verifications",
  ]) {
    await expect(
      db.prepare(`UPDATE ${table} SET rowid=rowid`).run(),
    ).rejects.toThrow(/Immutable/);
    await expect(db.prepare(`DELETE FROM ${table}`).run()).rejects.toThrow(
      /Immutable/,
    );
  }
});
it("preserves separate evidence failures and never settles or replays abstentions", async () => {
  const cases = [
    ["missing", []],
    ["unavailable", [{ ...observation, unavailable: true }]],
    ["invalid", [{ ...observation, observedAt: "bad" }]],
    ["stale", [{ ...observation, expiresAt: "2021-01-01T00:00:00.000Z" }]],
    ["incomplete", [{ gameId: "research" }]],
    ["insufficient", [{ ...observation, sufficient: false }]],
  ] as const;
  for (const [id, items] of cases) {
    expect(await capture({ ...forecast, id, observations: [...items] })).toBe(
      "abstain",
    );
    expect((await read(id)).snapshot.failures).toContain(id);
  }
  expect(
    (await read("incomplete")).snapshot.observations[0].observation,
  ).toEqual({ gameId: "research" });
  await capture(abstain);
  const original = await read("skip");
  expect(original).toMatchObject({
    snapshot: { reason: "Research only" },
    simulation: null,
    complete: false,
  });
  await expect(replayPregame(db, "skip")).rejects.toThrow(/abstention/);
  expect(await count("sports_simulations")).toBe(0);
  await capture();
  expect(await settle(db)).toMatchObject({ count: 1 });
  expect(await read("skip")).toEqual(original);
  expect((await read()).complete).toBe(false);
  await replayPregame(db, "run");
  expect((await read()).complete).toBe(true);
});
it("rejects cross-game observations, duplicate identities and broken prediction references", async () => {
  await expect(
    capture({
      ...forecast,
      observations: [{ ...observation, gameId: "fixture" }],
    }),
  ).rejects.toThrow(/game mismatch/);
  await capture();
  await expect(capture()).rejects.toThrow(/lineage/);
  expect(await count("sports_simulations")).toBe(1);
  await db.prepare("DROP TRIGGER sports_pregame_no_update").run();
  await db
    .prepare(
      "UPDATE sports_pregame_assessments SET prediction_version_id='pred_version_p1'",
    )
    .run();
  await expect(read()).rejects.toThrow(/mismatch/);
});
it.each([
  ["snapshot", "json_set(snapshot,'$.game.season',2000)", "Evidence"],
  ["input_json", "json_set(input_json,'$.seed',999)", "Input"],
  ["input_json", "json_set(input_json,'$.version','unknown')", "Unsupported"],
  ["output_json", "json_set(output_json,'$.confidence',0)", "Output"],
])("fails closed on corrupt %s (%s)", async (column, expression, reason) => {
  await capture();
  await db.prepare("DROP TRIGGER sports_pregame_no_update").run();
  await db
    .prepare(`UPDATE sports_pregame_assessments SET ${column}=${expression}`)
    .run();
  const failed = await replayPregame(db, "run");
  expect(failed.status).toBe("failed");
  expect(failed.failure).toContain(reason);
  expect(await replayPregame(db, "run")).toEqual(failed);
  await expect(read()).rejects.toThrow();
});
it("rolls back prediction deactivation, simulation and audit after failed snapshot insertion", async () => {
  await capture();
  const prior = await count("sports_governance_log");
  await db
    .prepare(
      `CREATE TRIGGER fault BEFORE INSERT ON sports_pregame_assessments BEGIN SELECT RAISE(ABORT,'fixture fault'); END`,
    )
    .run();
  await expect(capture({ ...forecast, id: "next" })).rejects.toThrow(
    /fixture fault/,
  );
  expect(await count("sports_governance_log")).toBe(prior);
  expect(await count("sports_simulations")).toBe(1);
  expect(
    await db
      .prepare("SELECT active FROM sports_predictions WHERE game_id='research'")
      .first("active"),
  ).toBe(1);
  await db.prepare("DROP TRIGGER fault").run();
  await capture({ ...forecast, id: "next" });
  expect(await count("sports_simulations")).toBe(2);
});
it("restricts evidence inspection to the local Governor and keeps Portal history free of evidence", async () => {
  await capture();
  const get = (token: string, local = true) =>
    bemaxCommandsApi(
      new Request("https://portal.test/api/bemax/commands/preview", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ command: "show sports evidence run" }),
      }),
      bindings,
      local ? { ...ledger, inspectEvidence } : undefined,
    );
  expect((await get("synthetic-operator-token"))?.status).toBe(403);
  expect((await get("synthetic-test-token", false))?.status).toBe(400);
  expect(await (await get("synthetic-test-token"))?.json()).toEqual(
    await read(),
  );
  const response = await sportsApi(
    new Request("https://portal.test/api/sports/history?gameId=research"),
    bindings,
  );
  const body = await response!.text();
  expect(body).toContain((await read()).simulation!.input.predictionId);
  expect(body).not.toContain("fixture://");
});
it("does not trust a prior success after corruption", async () => {
  await capture();
  await settle(db);
  await replayPregame(db, "run");
  await db.prepare("DROP TRIGGER sports_pregame_no_update").run();
  await db
    .prepare(
      `UPDATE sports_pregame_assessments SET input_json=json_set(input_json,'$.seed',456)`,
    )
    .run();
  await expect(replayPregame(db, "run")).rejects.toThrow(/no longer matches/);
  await expect(read()).rejects.toThrow(/fingerprint/);
});
it("rejects truncated output even with a recalculated hash", async () => {
  await capture();
  await db.prepare("DROP TRIGGER sports_pregame_no_update").run();
  await db
    .prepare(
      `UPDATE sports_pregame_assessments SET output_json='{}',output_hash=?`,
    )
    .bind(await sha256("{}"))
    .run();
  expect(await replayPregame(db, "run")).toMatchObject({
    status: "failed",
    failure: "Original output mismatch",
  });
});
it("recovers from a failed verification audit without changing the snapshot", async () => {
  await capture();
  const original = await read();
  await db
    .prepare(
      `CREATE TRIGGER fail_log BEFORE INSERT ON sports_governance_log WHEN NEW.event_type='replay.verified' BEGIN SELECT RAISE(ABORT,'audit fault'); END`,
    )
    .run();
  await expect(replayPregame(db, "run")).rejects.toThrow(/audit fault/);
  expect(await read()).toEqual(original);
  await db.prepare("DROP TRIGGER fail_log").run();
  expect((await replayPregame(db, "run")).status).toBe("verified");
});
