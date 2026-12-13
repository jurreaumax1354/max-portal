import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { it, expect, beforeAll } from "vitest";
import { comparisonFixtures } from "./sports-comparison.fixture";
import {
  compare,
  reconstruct,
  replay,
  differences,
  crossGame,
  fingerprint,
  type Entry,
} from "../../../services/sports-data/nfl-comparison";
const { DB, TEST_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
};
let entries: Entry[];
beforeAll(async () => {
  await reset();
  await applyD1Migrations(DB, TEST_MIGRATIONS);
  entries = await comparisonFixtures(DB);
}, 30000);
it("combines three independent games, reorients away and keeps a neutral venue", async () => {
  const c = await compare(entries.slice(0, 3));
  expect(c.coverage).toMatchObject({
    games: 3,
    complete: 3,
    abstained: 3,
    replayed: 3,
    accuracyEligible: 0,
  });
  expect(c.history.findings[0]).toMatchObject({
    focal: "north",
    classification: "ROBUST_ACROSS_GAMES",
  });
  expect(c.history.findings[0].aggregate.opponents).toEqual([
    "tide",
    "ridge",
    "vale",
  ]);
  expect(c.entries[2].dossier.observed.schedule.neutral).toBe(true);
  expect(c.entries.every((e) => e.sensitivity?.mask.length)).toBe(true);
  expect(c.entries[0].dossier).not.toHaveProperty("classification");
});
it("counts two cutoffs once without importing later evidence or assigning a history", async () => {
  const c = await compare([entries[3], entries[0]]);
  expect(c.coverage).toEqual({
    games: 1,
    complete: 0,
    partial: 1,
    abstained: 1,
    unsupported: 1,
    replayed: 0,
    incompatible: 0,
    accuracyEligible: 0,
  });
  expect(c.history.findings).toEqual([]);
  expect(c.checks[0].every((r) => r.status === "WITHHELD")).toBe(true);
  expect(
    c.entries[0].dossier.observed.included.every(
      (s) => s.ingested <= c.entries[0].dossier.geometry.cutoff,
    ),
  ).toBe(true);
  expect(c.differences[0].map((x) => x.kind)).toContain("Missing evidence");
});
it("distinguishes specification, assumption, seed and algorithm differences", async () => {
  const c = await compare([entries[0], entries[4]]);
  expect(c.coverage.incompatible).toBe(2);
  expect(c.history.findings).toHaveLength(0);
  expect(
    c.differences[0].every((x) => x.references.every((id) => id.length === 64)),
  ).toBe(true);
  const d = structuredClone(entries[0].dossier);
  d.runs[0].assumption = "another assumption";
  d.runs[1].algorithm = "future";
  const kinds = differences(entries[0].dossier, d).map((x) => x.kind);
  expect(kinds).toContain("Scenario assumption");
  expect(kinds).toContain("Simulation algorithm");
  expect(
    c.differences[0].some((x) => x.kind === "Simulation configuration"),
  ).toBe(true);
});
it("reconstructs the export with exact evidence and rejects altered coverage or output", async () => {
  const c = await compare(entries.slice(0, 3));
  const exported = JSON.parse(JSON.stringify(c));
  expect(await reconstruct(exported)).toEqual(c);
  exported.coverage.complete = 0;
  await expect(reconstruct(exported)).rejects.toThrow(/integrity/);
  const d = structuredClone(entries[0].dossier);
  d.runs[0].outputs[0].events[0]++;
  await expect(replay(d)).rejects.toThrow(/frozen/);
});
it("rejects repeated dossiers and blocks shared prior packets", async () => {
  await expect(compare([entries[0], entries[0]])).rejects.toThrow(/Duplicate/);
  const ds = structuredClone(entries.slice(0, 2).map((x) => x.dossier));
  ds[1].observed.included = ds[0].observed.included;
  expect(crossGame(ds).reason).toMatch(/Shared prior/);
});
it("preserves traceable role, six panel measurements and simulation fingerprints", async () => {
  const c = await compare(entries.slice(0, 2));
  expect(c.differences[0].some((x) => x.kind === "Team identity")).toBe(true);
  expect(c.differences[0].some((x) => x.kind === "Measured score")).toBe(true);
  for (const d of c.entries) {
    for (const t of d.dossier.teams)
      expect(Object.keys(t.results)).toHaveLength(6);
  }
  expect(c.checks[0][0].input).toHaveLength(64);
  expect(c.checks[0][0].output).toBe(entries[0].dossier.runs[0].fingerprint);
  expect(await fingerprint(c.history)).toBe(
    await fingerprint((await compare(entries.slice(0, 2))).history),
  );
});
it("replays the full pressure omission cohort against the original game receipts", async () => {
  const c = await compare(entries.slice(0, 3));
  expect(c.maskedPressure?.aggregate.support).toBe(21);
  expect(c.history.findings[0].aggregate.support).toBe(24);
  expect(
    new Set(c.entries.flatMap((e) => e.priorGames.map((g) => g.awayTeamId)))
      .size,
  ).toBe(6);
  const broken = structuredClone(entries.slice(0, 2));
  broken[0].priorGames[0].game = "changed";
  await expect(compare(broken)).rejects.toThrow(/Historical game reference/);
});
it("reports unavailable replay for a fingerprinted but unsupported algorithm", async () => {
  const d = structuredClone(entries[0].dossier);
  const { fingerprint: old, ...body } = d.runs[0];
  body.algorithm = "unknown-v2";
  const next = await fingerprint(body);
  expect(next).not.toBe(old);
  d.runs[0] = { ...body, fingerprint: next };
  d.prediction.scenarioIds[0] = next;
  const { accuracy, prediction, dossierId, ...report } = d;
  d.dossierId =
    prediction.dossierId =
    accuracy.dossierId =
      await fingerprint(report);
  expect(d.dossierId).not.toBe(dossierId);
  expect((await replay(d)).every((r) => r.status === "UNAVAILABLE")).toBe(true);
});
