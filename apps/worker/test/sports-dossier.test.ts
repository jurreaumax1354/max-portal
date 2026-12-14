import { applyD1Migrations, reset, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, expect, it } from "vitest";
import { setup } from "./sports-pregame.fixture";
import { at } from "./sports-matchup.fixture";
import { seedPanels } from "./sports-sicm.fixture";
import { seedGeometry } from "./sports-geometry.fixture";
import { freezeMatchup } from "../src/sports-matchup";
import { buildDossier } from "../src/sports-dossier";
import { canonical } from "../src/sports-pregame";
import { sha256 } from "../src/access";
const { DB: db, TEST_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
};
beforeEach(async () => {
  await reset();
  await applyD1Migrations(db, TEST_MIGRATIONS);
  await setup(db);
  await seedGeometry(db);
  await seedPanels(db);
});
const dossier = async (hour: number) =>
  buildDossier(db, (await freezeMatchup(db, "research", at(hour))).id);
it("withholds unsupported comparisons and missing CSP before the second packet", async () => {
  const early = (await dossier(10)).gameCenter;
  expect(early.partial).toBe(true);
  expect(early.plays).toBe(30);
  expect(early.excluded.length).toBeGreaterThan(0);
  expect(early.panels[0].ci).toBeNull();
  expect(early.scenarios.every((s) => s.output === null)).toBe(true);
  const late = (await dossier(16)).gameCenter;
  expect(late.plays).toBe(60);
  expect(late.panels.map((p) => p.ci)).toEqual([23, 20]);
  expect(late.digest).not.toBe(early.digest);
  expect((await buildDossier(db, early.snapshotId)).gameCenter).toEqual(early);
});
it("binds empirical replay to the paired assessments and keeps forecasts and grades out", async () => {
  const { gameCenter: d, prediction, accuracy } = await dossier(16);
  expect(d.partial).toBe(false);
  expect(d.scope).toBe("SYNTHETIC_RESEARCH");
  expect(d.comparisons).toHaveLength(5);
  for (const { reference, fingerprint, ...run } of d.scenarios) {
    expect(reference.snapshotId).toBe(d.snapshotId);
    expect(reference.assessments.map((a) => a.id)).toEqual(
      d.panels.map((p) => p.id),
    );
    expect(run.assumption).toContain("equal weight");
    expect(run.output?.delta).toEqual(
      run.output!.alternative.map((n, i) => n - run.output!.baseline[i]),
    );
    expect(await sha256(canonical({ reference, run }))).toBe(fingerprint);
  }
  expect(d.scenarios.some((s) => s.output?.delta.some((n) => n !== 0))).toBe(
    true,
  );
  expect(prediction.decision).toBe("abstain");
  expect(accuracy.eligible).toBe(false);
  expect(prediction.dossierId).toBe(d.digest);
  expect((await dossier(16)).gameCenter).toEqual(d);
});
