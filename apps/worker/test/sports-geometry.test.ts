import { applyD1Migrations, reset, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, expect, it } from "vitest";
import { setup } from "./sports-pregame.fixture";
import { at } from "./sports-matchup.fixture";
import {
  prepare,
  packetFor,
  seedGeometry,
  snap,
} from "./sports-geometry.fixture";
import { observe, freezeMatchup } from "../src/sports-matchup";
import { assessSicm } from "../src/sports-sicm";
import { request } from "./sports-sicm.fixture";
import { analyzeGeometry } from "../src/sports-geometry";
import {
  geometry,
  type Play,
} from "../../../services/sports-data/nfl-geometry";
const { DB: db, TEST_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
};
beforeEach(async () => {
  await reset();
  await applyD1Migrations(db, TEST_MIGRATIONS);
  await setup(db);
});
const freeze = (hour = 16) => freezeMatchup(db, "research", at(hour));
const analyze = async () => analyzeGeometry(db, (await freeze()).id);
it("compares identical sack totals on 10 and 50 opportunities without a sample threshold", async () => {
  const base = await prepare(db);
  for (const [team, n] of [
    ["h", 10],
    ["a", 50],
  ] as const)
    await observe(
      db,
      await packetFor(
        db,
        base,
        team,
        Array.from({ length: n }, (_, i) => snap(i, team + "x", team)),
      ),
    );
  const [h, a] = (await analyze()).report.sides;
  expect(h.defense.rates.sack).toMatchObject({
    numerator: 2,
    denominator: 10,
    observed: 0.2,
    sufficiency: "NOT_ESTABLISHED",
  });
  expect(a.defense.rates.sack).toMatchObject({
    numerator: 2,
    denominator: 50,
    observed: 0.04,
  });
  expect(h.findings[1].beneficiary).toBeNull();
});
it("requires directional agreement, and distinguishes offensive explosive production from defensive events", async () => {
  await seedGeometry(db);
  const { report, digest } = await analyze();
  const [h, a] = report.sides;
  expect(h.findings.map((f) => f.beneficiary)).toEqual([
    "h",
    "h",
    "h",
    "a",
    "h",
  ]);
  expect(a.findings.every((x) => x.beneficiary === null)).toBe(true);
  expect(h.defense.rates.pressure.observed).toBe(0.3);
  expect(h.protection.rates.turnover.observed).toBe(0.1);
  expect(report.policy).toBe("as-of-v1");
  expect(report.geometryPolicy).toBe("nfl-exposure-v1");
  expect(report.sources[0].fingerprint).toHaveLength(64);
  expect(report.samples[0].hash).toHaveLength(64);
  expect((await analyze()).digest).toBe(digest);
});
it("keeps separate denominators, explicit negatives, missing flags and every exclusion", async () => {
  const base = await prepare(db);
  const rows: Partial<Play>[] = [
    {},
    { type: "run" },
    { type: "kneel" },
    { type: "special" },
    { type: "spike" },
    { penalty: true },
    { nullified: true },
    { pressure: null, sack: false },
    { blockOpportunity: false },
    { blockOpportunity: null },
    { yards: null, turnover: null, disruption: null },
  ];
  await observe(
    db,
    await packetFor(
      db,
      base,
      "a",
      rows.map((x, i) => ({ ...snap(i, "a", "ax"), ...x })),
    ),
  );
  const u = (await analyze()).report.sides[0].protection;
  expect(u.rates.pressure.denominator).toBe(2);
  expect(u.rates.sack.denominator).toBe(3);
  expect(u.rates.explosive.denominator).toBe(5);
  expect(u.rates.turnover.denominator).toBe(5);
  expect(u.rates.disruption.denominator).toBe(2);
  expect(u.rates.pressure.coverage).toBe("INCOMPLETE");
  expect(u.rates.pressure.excluded.map((e) => e.reason)).toEqual([
    "not a pass",
    "kneel",
    "special",
    "spike",
    "penalty",
    "nullified",
    "missing pressure",
    "not an opportunity",
    "unknown opportunity",
  ]);
  for (const r of Object.values(u.rates))
    expect(r.denominator + r.excluded.length).toBe(rows.length);
  expect(
    u.contexts.find((c) => c.label === "down 1, 10 to go, offense trailing")
      ?.rates.sack.numerator,
  ).toBe(1);
});
it("does not convert missing exposure into zero or infer pressure from a sack", async () => {
  const base = await prepare(db);
  await observe(
    db,
    await packetFor(db, base, "h", [
      { ...snap(0, "hx", "h"), pressure: null, disruption: false },
    ]),
  );
  const d = (await analyze()).report.sides[0].defense;
  expect(d.rates.pressure.observed).toBeNull();
  expect(d.rates.sack.observed).toBe(1);
  expect(d.rates.disruption.observed).toBe(0);
});
it("holds mixed structural counterexamples despite identical marginal totals", () => {
  const samples = [
    ["hx", "h", 10],
    ["ax", "a", 20],
    ["h", "hx", 10],
    ["a", "ax", 20],
  ].flatMap(([o, d, n]) =>
    Array.from({ length: Number(n) }, (_, i) => ({
      play: snap(i, String(o), String(d)),
      gameId: "synthetic",
      reference: `${o}/${i}`,
      hash: "fixture",
      observation: "fixture",
    })),
  );
  expect(geometry(samples, "h", "a")[0].findings[1].verdict).toBe(
    "MIXED_OR_EQUAL",
  );
});
it("binds MG and research consumers to exactly the historical cutoff without promoting a WP012 score", async () => {
  await seedGeometry(db);
  const early = await freeze(10),
    late = await freeze();
  const a = await assessSicm(db, request(early.id));
  const original = await analyzeGeometry(db, early.id, a.id);
  expect(original.report.samples).toHaveLength(30);
  expect(original.report.excluded[0].reason).toBe("published-late");
  expect(original.sicm.dimensions.MG).toEqual([original.report.sources[0].id]);
  expect(original.prediction.decision).toBe("abstain");
  expect(original.simulation.assessmentId).toBe(a.id);
  expect(a.results.MG.score).toBeNull();
  await expect(analyzeGeometry(db, late.id, a.id)).rejects.toThrow(/mismatch/);
  expect((await analyze()).report.samples).toHaveLength(60);
  expect(await analyzeGeometry(db, early.id, a.id)).toEqual(original);
});
it.each([
  "duplicate",
  "participant",
  "fingerprint",
  "timeline",
  "invalid down",
  "missing receipt",
])("rejects %s", async (mode) => {
  const base = await prepare(db);
  const play = snap(0, "hx", "h");
  const input = await packetFor(db, base, "h", [play]);
  switch (mode) {
    case "duplicate":
      input.value.plays.push(play);
      break;
    case "participant":
      play.offense = "a";
      break;
    case "fingerprint":
      input.raw = { ...input.value, plays: [] };
      break;
    case "timeline":
      input.value.ended = at(8);
      break;
    case "invalid down":
      play.down = 5;
      break;
    case "missing receipt":
      input.value.eventReceipt = "unknown";
  }
  await observe(db, input);
  await expect(analyze()).rejects.toThrow(/Invalid|Duplicate|Missing/);
});
it("does not promote projected evidence or make silent use of unconfirmed exposure", async () => {
  const base = await prepare(db);
  const input = await packetFor(db, base, "h", [snap(0, "hx", "h")]);
  await observe(db, { ...input, quality: "projected" });
  const { report } = await analyze();
  expect(report.rejected).toHaveLength(1);
  expect(report.samples).toHaveLength(0);
  expect(report.sides[0].findings.every((f) => f.beneficiary === null)).toBe(
    true,
  );
});
it("rejects a contradictory historical field reference", async () => {
  const base = await prepare(db);
  const input = await packetFor(db, base, "h", [snap(0, "hx", "h")]);
  await observe(db, { ...input, field: "nfl-plays:other" });
  await expect(analyze()).rejects.toThrow(/Invalid play packet/);
});
