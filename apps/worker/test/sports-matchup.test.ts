import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, it, expect } from "vitest";
import { setup } from "./sports-pregame.fixture";
import { at, event, enroll } from "./sports-matchup.fixture";
import {
  mapEvent,
  observe,
  freezeMatchup,
  readMatchup,
  matchupInputs,
} from "../src/sports-matchup";
const { DB: db, TEST_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
};
beforeEach(async () => {
  await reset();
  await applyD1Migrations(db, TEST_MIGRATIONS);
  await setup(db);
});
const other = {
  ...event,
  provider: "fixture-beta",
  event: "two",
  reference: "fixture://beta/two",
  raw: { synthetic: true, id: "two" },
};
const freeze = (hour = 10) => freezeMatchup(db, "research", at(hour));
it("binds two source ids to one catalog game, retries and reports observation range", async () => {
  expect((await mapEvent(db, other)).method).toBe("unresolved");
  const input = await enroll(db);
  expect((await mapEvent(db, event)).id).toBe(input.receipt);
  const alias = await mapEvent(db, other);
  expect(alias).toMatchObject({ game: "research", method: "deterministic" });
  expect(await mapEvent(db, other)).toEqual(alias);
  expect(
    (await mapEvent(db, { ...other, observed: at(6), ingested: at(7) })).method,
  ).toBe("established");
  expect(
    await db
      .prepare("SELECT * FROM sports_provider_history WHERE event='two'")
      .first(),
  ).toMatchObject({ first_observed: at(1), last_observed: at(6) });
});
it("records participant and event collisions without rebinding", async () => {
  await enroll(db);
  for (const change of [
    { homeTeamId: "x" },
    { phase: "playoff" },
    { neutral: true },
  ])
    expect(await mapEvent(db, { ...event, ...change })).toMatchObject({
      method: "conflict",
      game: null,
    });
  expect((await mapEvent(db, event, "fixture")).method).toBe("conflict");
  expect((await mapEvent(db, event)).game).toBe("research");
});
it("never merges ambiguous dates, rounds, venues or neutral-site reversals", async () => {
  await enroll(db);
  for (const change of [
    { gameDate: at(25) },
    { round: "final" },
    { venue: "other" },
    { neutral: true },
  ])
    expect(await mapEvent(db, { ...other, ...change })).toMatchObject({
      method: "candidate",
      candidates: ["research"],
      game: null,
    });
  expect(
    (await mapEvent(db, { ...other, awayTeamId: "h", homeTeamId: "a" })).game,
  ).toBeNull();
});
it.each(["mlb", "nba", "nhl"])(
  "keeps distinct %s legs and neutral-site games against the same opponent",
  async (sport) => {
    const leagueId = "league_" + sport;
    await db
      .prepare(
        `INSERT INTO sports_teams(id,league_id,name,city,abbreviation) VALUES('hh',?1,'H','Synthetic','H'),('aa',?1,'A','Synthetic','A')`,
      )
      .bind(leagueId)
      .run();
    for (const leg of ["1", "2"]) {
      const gameDate = at(24 + Number(leg));
      await db
        .prepare(
          `INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,season,game_date) VALUES(?,?,'hh','aa',2099,?)`,
        )
        .bind(leg, leagueId, gameDate)
        .run();
      const slot = {
        leagueId,
        leg,
        gameDate,
        neutral: true,
        venue: "Synthetic",
        homeTeamId: "hh",
        awayTeamId: "aa",
      };
      await mapEvent(db, { ...event, ...slot, event: "a" + leg }, leg);
      expect(
        (await mapEvent(db, { ...other, ...slot, event: "b" + leg })).game,
      ).toBe(leg);
    }
    expect(
      (
        await mapEvent(db, {
          ...other,
          leagueId,
          homeTeamId: "hh",
          awayTeamId: "aa",
        })
      ).candidates,
    ).toEqual(["1", "2"]);
  },
);
it("competing bindings have at most one accepted root", async () => {
  await enroll(db);
  await Promise.allSettled([
    mapEvent(db, other),
    mapEvent(db, { ...other, raw: { synthetic: 2 } }),
  ]);
  expect(
    await db
      .prepare(
        "SELECT count(*) n FROM sports_event_log WHERE event='two' AND method='deterministic'",
      )
      .first("n"),
  ).toBe(1);
});
it("pins a schedule to each cutoff, including postponement and rescheduling", async () => {
  await enroll(db);
  const before = await freeze();
  await mapEvent(db, {
    ...event,
    published: at(11),
    observed: at(11),
    ingested: at(12),
    status: "postponed",
  });
  await expect(freeze(13)).rejects.toThrow(/schedule/);
  await mapEvent(db, {
    ...event,
    published: at(14),
    observed: at(15),
    ingested: at(16),
    gameDate: at(48),
  });
  expect(await freeze()).toEqual(before);
  expect((await freeze(25)).schedule.gameDate).toBe(at(48));
  await expect(freeze(48)).rejects.toThrow(/pregame/);
});
it("separates unknown, late, invalid, expired and future evidence from known inputs", async () => {
  const o = await enroll(db);
  const id = await observe(db, o);
  expect(await observe(db, o)).toBe(id);
  for (const change of [
    { published: null },
    { observed: null },
    { published: at(6) },
    { ingested: at(12) },
    { observed: at(11), ingested: at(12) },
    { published: at(11), observed: at(12), ingested: at(12) },
    { validUntil: at(10) },
    { validFrom: at(11) },
  ])
    await observe(db, { ...o, ...change });
  const result = await freeze();
  expect(result.included.map((x) => x.id)).toEqual([id]);
  expect(result.excluded.map((x) => x.reason).sort()).toEqual(
    [
      "unknown-time",
      "unknown-time",
      "contradictory-time",
      "ingested-late",
      "observed-late",
      "published-late",
      "expired",
      "future",
    ].sort(),
  );
  expect(result.missing).toEqual(["a"]);
});
it("handles out-of-order revisions and never upgrades projected starters", async () => {
  const o = {
    ...(await enroll(db)),
    category: "lineup" as const,
    field: "starter",
    player: "p",
    quality: "projected" as const,
  };
  const later = await observe(db, {
    ...o,
    published: at(11),
    observed: at(11),
    ingested: at(12),
    value: "other",
    raw: { synthetic: 2 },
  });
  const prior = await observe(db, o);
  expect((await freeze()).included[0].id).toBe(prior);
  expect((await freeze(13)).included[0]).toMatchObject({
    id: later,
    source: { quality: "projected" },
  });
  expect(
    (await freezeMatchup(db, "research", at(10), "confirmed-only-v1")).included,
  ).toEqual([]);
});
it("excludes provider disagreement from both sides", async () => {
  const o = await enroll(db);
  const b = await mapEvent(db, other);
  await observe(db, o);
  await observe(db, {
    ...o,
    receipt: b.id,
    provider: other.provider,
    event: other.event,
    reference: other.reference,
    raw: other.raw,
    value: "x",
  });
  const s = await freeze();
  expect(s.included).toEqual([]);
  expect(s.excluded.map((x) => x.reason)).toEqual([
    "conflicting",
    "conflicting",
  ]);
});
it("freezes versions by raw source and policy; leaves dimensions unmeasured", async () => {
  const o = await enroll(db);
  await observe(db, o);
  const first = await freeze();
  expect(await freeze()).toEqual(first);
  expect(
    (await freezeMatchup(db, "research", at(10), "confirmed-only-v1")).id,
  ).not.toBe(first.id);
  await observe(db, { ...o, raw: { synthetic: "changed" } });
  expect((await freeze()).id).not.toBe(first.id);
  expect(await readMatchup(db, first.id)).toEqual(first);
  expect(matchupInputs(first)).toMatchObject({
    simulation: { snapshotId: first.id },
    prediction: { decision: "abstain" },
    sicm: {
      dimensions: { TI: [], PS: [], FR: [], MG: [], CP: [], CSP: [] },
      availableObservationIds: [first.included[0].id],
    },
  });
  console.log("synthetic snapshot", first.id);
});
it("rejects cross-game, unknown reference, wrong team and provider", async () => {
  const o = await enroll(db);
  for (const change of [
    { game: "fixture" },
    { receipt: "missing" },
    { provider: "other" },
    { team: "unknown" },
  ])
    await expect(observe(db, { ...o, ...change })).rejects.toThrow(
      /reference|conflict/,
    );
});
it("rejects mutable history and detects damaged source and snapshot", async () => {
  await observe(db, await enroll(db));
  const first = await freeze();
  for (const t of [
    "sports_event_log",
    "sports_matchup_observations",
    "sports_matchup_snapshots",
  ]) {
    await expect(db.prepare(`DELETE FROM ${t}`).run()).rejects.toThrow(
      /immutable/,
    );
    await expect(
      db.prepare(`INSERT OR REPLACE INTO ${t} SELECT * FROM ${t}`).run(),
    ).rejects.toThrow(/immutable/);
  }
  for (const t of ["sports_matchup_observations", "sports_matchup_snapshots"]) {
    await db.prepare(`DROP TRIGGER ${t}_UPDATE`).run();
    await db.prepare(`UPDATE ${t} SET body='{}'`).run();
  }
  await expect(freeze()).rejects.toThrow(/fingerprint/);
  await expect(readMatchup(db, first.id)).rejects.toThrow(/fingerprint/);
});
it("rejects excessive payload or aggregate instead of dropping facts", async () => {
  const o = await enroll(db);
  await expect(observe(db, { ...o, raw: "💡".repeat(9000) })).rejects.toThrow(
    /byte limit/,
  );
  for (let i = 0; i < 3; i++)
    await observe(db, { ...o, field: String(i), value: "x".repeat(24000) });
  await expect(freeze()).rejects.toThrow(/snapshot byte/);
});
it("does not revive withdrawn evidence or mistake repeated schedule retrieval for a postponement", async () => {
  const o = await enroll(db);
  await observe(db, o);
  await observe(db, {
    ...o,
    published: at(6),
    observed: at(7),
    ingested: at(8),
    validUntil: at(9),
  });
  await mapEvent(db, { ...event, observed: at(3), ingested: at(4) });
  const snapshot = await freeze();
  expect(snapshot.included).toEqual([]);
  expect(snapshot.excluded.map((x) => x.reason).sort()).toEqual([
    "expired",
    "superseded",
  ]);
});
it("uses the normalized NFL catalog without inferring source times from its current data", async () => {
  const { NflDataProvider } =
    await import("../../../services/sports-data/providers/nfl");
  const { SportsDataWriteRepository } =
    await import("../../../services/sports-data/repository");
  const game = {
    externalId: "synthetic",
    homeTeamExternalId: "red",
    awayTeamExternalId: "blue",
    kickoffIso: at(24),
    state: "scheduled",
  };
  await new NflDataProvider(new SportsDataWriteRepository(db)).ingest({
    season: 2099,
    teams: ["red", "blue"].map((externalId) => ({
      externalId,
      city: "Synthetic",
      nickname: externalId,
      abbr: externalId,
    })),
    games: [game],
    players: [],
    injuries: [],
    standings: [],
  });
  const e = {
    ...event,
    homeTeamId: "nfl_team_red",
    awayTeamId: "nfl_team_blue",
    event: game.externalId,
    raw: game,
    published: null,
  };
  expect((await mapEvent(db, e, "nfl_synthetic")).game).toBe("nfl_synthetic");
  await expect(freezeMatchup(db, "nfl_synthetic", at(10))).rejects.toThrow(
    /known schedule/,
  );
});
it("holds new aliases for review after schedule drift", async () => {
  await enroll(db);
  await mapEvent(db, {
    ...event,
    gameDate: at(48),
    published: at(3),
    observed: at(4),
    ingested: at(5),
  });
  expect((await mapEvent(db, other)).method).toBe("candidate");
  expect((await mapEvent(db, { ...other, gameDate: at(48) })).method).toBe(
    "candidate",
  );
});
it("links only included observation IDs to future dimension inputs", async () => {
  const o = await enroll(db);
  const id = await observe(db, o);
  const late = await observe(db, { ...o, ingested: at(13) });
  const snapshot = await freeze();
  expect(matchupInputs(snapshot, { TI: [id] }).sicm.dimensions.TI).toEqual([
    id,
  ]);
  expect(() => matchupInputs(snapshot, { PS: [late] })).toThrow(/Unknown SICM/);
});
