import { applyD1Migrations, reset, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, expect, it } from "vitest";
import { setup } from "./sports-pregame.fixture";
import { at, enroll } from "./sports-matchup.fixture";
import { fact, request, seedPanels, history } from "./sports-sicm.fixture";
import { observe, freezeMatchup } from "../src/sports-matchup";
import { assessSicm, readSicm, sicmViews } from "../src/sports-sicm";
import { researchCI } from "../../../services/sports-data/sicm-research";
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
const assess = async () => assessSicm(db, request((await freeze()).id));
it("traces six ordinal measurements to eligible observations and computes canonical CI only when complete", async () => {
  await seedPanels(db);
  const [early, away, late, other] = await history(db);
  expect(early.results.CSP).toMatchObject({
    status: "INSUFFICIENT_EVIDENCE",
    score: null,
    missing: ["a:allowedExplosivePlay"],
  });
  expect(early.ci).toBeNull();
  expect(early.excluded[0].reason).toBe("published-late");
  expect(early.results.CSP.evidence).not.toContain(early.excluded[0].id);
  expect(early.id).not.toBe(late.id);
  expect(away.opponent).toBe("h");
  expect(other.results.MG.score).toBe(1);
  expect(Object.keys(late.results)).toEqual([
    "TI",
    "PS",
    "FR",
    "MG",
    "CP",
    "CSP",
  ]);
  expect(Object.values(late.results).map((x) => x.score)).toEqual([
    4, 3, 2, 4, 1, 5,
  ]);
  expect(late.ci).toBe(23);
  const snap = await freeze();
  for (const r of Object.values(late.results)) {
    expect(r.status).toBe("MEASURED");
    expect(r.evidence).toHaveLength(2);
    expect(r.explanation).toContain(`= ${r.score}`);
    for (const id of r.evidence)
      expect(snap.included.find((o) => o.id === id)?.source.category).toBe(
        r.category,
      );
  }
});
it("returns explicit unknowns and no CI for a bare schedule", async () => {
  await enroll(db);
  const a = await assess();
  expect(a.status).toBe("PARTIAL");
  for (const r of Object.values(a.results)) {
    expect(r.status).toBe("UNAVAILABLE");
    expect(r.score).toBeNull();
  }
  expect(a.ci).toBeNull();
});
it("preserves conflict references and does not score through them", async () => {
  const o = await seedPanels(db);
  await observe(db, fact(o, "a", "stat", "allowedPressure", "0000"));
  const a = await assess();
  expect(a.results.MG).toMatchObject({
    status: "CONFLICTING_EVIDENCE",
    score: null,
  });
  expect(a.results.MG.conflicts.sort()).toEqual(
    a.excluded.map((x) => x.id).sort(),
  );
  expect(a.results.PS.score).toBe(3);
  expect(a.ci).toBeNull();
});
it("rejects mismatched prior contests within one team pair", async () => {
  const o = await seedPanels(db),
    x = fact(o, "h", "form", "executedPass", "1110", 11);
  await observe(db, {
    ...x,
    value: { ...(x.value as object), priorGame: "different" },
  });
  expect((await assess()).results.TI.status).toBe("CONFLICTING_EVIDENCE");
});
it("does not score incomplete or post-publication inputs", async () => {
  const o = await seedPanels(db);
  for (const [field, value] of [
    ["plannedPass", { quarters: { first: true } }],
    [
      "executedPass",
      {
        ...(fact(o, "h", "form", "executedPass", "1101").value as object),
        ended: at(15),
      },
    ],
  ] as const)
    await observe(db, { ...fact(o, "h", "form", field, "0000", 11), value });
  const r = (await assess()).results.TI;
  expect(r.rejected).toHaveLength(2);
  expect(r.score).toBeNull();
});
it("separates reported from confirmed specification versions", async () => {
  await seedPanels(db);
  const a = await assess();
  const b = await assessSicm(db, {
    ...request(a.snapshotId),
    version: "nfl-panel-v2",
  });
  expect(a.specHash).not.toEqual(b.specHash);
  expect(a.id).not.toEqual(b.id);
  expect(b.results.FR.score).toBeNull();
  expect(b.results.FR.rejected).toHaveLength(1);
  expect(b.ci).toBeNull();
});
it("rejects approval, operation, score, version, team and CI overrides", async () => {
  await enroll(db);
  const req = request((await freeze()).id);
  for (const override of [
    { scope: "OPERATIONAL" },
    { state: "APPROVED" },
    { score: 5 },
    { version: "approved" },
    { team: "other" },
    { ci: 20 },
  ])
    await expect(
      assessSicm(db, { ...req, ...override } as typeof req),
    ).rejects.toThrow();
  expect(
    await db
      .prepare("SELECT count(*) n FROM sports_sicm_assessments")
      .first("n"),
  ).toBe(0);
});
it("rejects missing, unmeasured, unsupported and invalid scores for CI", async () => {
  await seedPanels(db);
  const { results } = await assess();
  for (const score of [null, 0, 6, 1.5, NaN, Infinity])
    expect(researchCI({ ...results, TI: { ...results.TI, score } })).toBeNull();
  for (const status of [
    "UNAVAILABLE",
    "INSUFFICIENT_EVIDENCE",
    "CONFLICTING_EVIDENCE",
  ] as const)
    expect(
      researchCI({ ...results, PS: { ...results.PS, status, score: 1 } }),
    ).toBeNull();
  expect(
    researchCI({ ...results, PS: { ...results.PS, evidence: [] } }),
  ).toBeNull();
});
it("retains original receipt, explanation and score when a later update is eligible", async () => {
  const o = await seedPanels(db);
  const a = await assess();
  expect(await assess()).toEqual(a);
  expect(
    await db
      .prepare("SELECT count(*) n FROM sports_sicm_assessments")
      .first("n"),
  ).toBe(1);
  await observe(db, fact(o, "h", "form", "executedPass", "1100", 13));
  const b = await assess();
  expect(b.results.TI.score).toBe(5);
  expect(b.id).not.toBe(a.id);
  expect(await readSicm(db, a.id)).toEqual(a);
  expect(await assessSicm(db, request(a.snapshotId))).toEqual(a);
});
it("guards against delete, update, replace and damaged assessment reads", async () => {
  await seedPanels(db);
  const a = await assess();
  for (const table of ["sports_sicm_assessments", "sports_sicm_specs"])
    for (const sql of [
      `UPDATE ${table} SET body=body`,
      `DELETE FROM ${table}`,
      `INSERT OR REPLACE INTO ${table} SELECT * FROM ${table}`,
    ])
      await expect(db.prepare(sql).run()).rejects.toThrow(/immutable/);
  await db.prepare("DROP TRIGGER sicm_assessment_update").run();
  await db
    .prepare("UPDATE sports_sicm_assessments SET body=json_set(body,'$.ci',0)")
    .run();
  await expect(readSicm(db, a.id)).rejects.toThrow(/verification/);
});
it("offers consumer references and explanations without creating a forecast", async () => {
  await seedPanels(db);
  const a = await assess();
  const views = await sicmViews(db, a.id);
  expect(views.simulation.assessmentId).toBe(a.id);
  expect(views.prediction.decision).toBe("abstain");
  expect(views.gameCenter.dimensions).toEqual(a.results);
  expect(
    await db
      .prepare(
        "SELECT count(*) n FROM sports_predictions WHERE game_id='research'",
      )
      .first("n"),
  ).toBe(0);
});
