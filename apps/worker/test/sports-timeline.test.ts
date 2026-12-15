import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { it, expect, beforeAll } from "vitest";
import { timelineFixtures } from "./sports-timeline.fixture";
import {
  catalog,
  panel,
  dossier,
  changes,
  structure,
  timeline,
  reopen,
  type Snapshot,
} from "../../../services/sports-data/nfl-timeline";
import { dimensions } from "../../../services/sports-data/sicm-research";
const { DB, TEST_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_MIGRATIONS: D1Migration[];
};
let all: Snapshot[];
const id = (i: number) => dossier(all[i]).dossierId;
const config = (...ns: number[]) => ({
  team: "north",
  ids: ns.map(id),
  scenario: "pressure",
  compareId: id(3),
});
beforeAll(async () => {
  await reset();
  await applyD1Migrations(DB, TEST_MIGRATIONS);
  all = await timelineFixtures(DB);
}, 30000);
it("orders canonical games, groups cutoffs and pins away defense", () => {
  const groups = catalog([...all].reverse(), "north");
  expect(groups.map((g) => g.length)).toEqual([2, 2, 1]);
  const d = dossier(all[1]);
  expect(panel(d, "north")).toMatchObject({ role: "Away", opponent: "ridge" });
  expect(structure(d, "north")[0].raw?.[0]).toBe(
    d.comparisons[0].raw?.values[2],
  );
  expect(catalog(all, "vale")).toHaveLength(1);
  expect(
    dimensions.every(
      (k) => panel(d, "north").assessment.results[k].evidence.length > 0,
    ),
  ).toBe(true);
});
it("qualifies the WP015 pool, identifies missing drives, compares recent support and preserves abstentions", async () => {
  const r = await timeline(all, config(2, 0, 1));
  expect(r.coverage).toMatchObject({
    games: 3,
    complete: 3,
    abstained: 3,
    accuracyEligible: 0,
    replayed: 3,
    dependencyWarnings: 3,
  });
  expect(r.full.q.raw?.units.map((x) => x.rate)).toEqual(
    r.full.pressure?.aggregate.pooled?.values,
  );
  expect(r.full.q.counts).toMatchObject({ plays: 96, unknownDrive: 96 });
  expect(r.full.q.possession).toBeTruthy();
  expect(r.recent.q.counts.targets).toHaveLength(2);
  expect(r.recent.pressure!.aggregate.support).toBeLessThan(
    r.full.pressure!.aggregate.support,
  );
  expect(r.warnings[0]).toContain("UNKNOWN drive");
  expect(r.saved.qualification).toContain(r.full.q.fingerprint);
});
it("does not count another cutoff as another game or upgrade historical evidence", async () => {
  await expect(timeline(all, config(0, 3))).rejects.toThrow("one snapshot");
  const r = await timeline(all, { ...config(3), compareId: id(0) });
  expect(r.coverage).toMatchObject({
    games: 1,
    partial: 1,
    unsupported: 1,
    replayed: 0,
  });
  expect(r.change.entered.length).toBeGreaterThan(0);
  expect(r.change.delta.map((x) => x.label)).toContain("Common support");
  expect(
    r.full.q.included.every((x) => x.row.ingested <= r.anchor.geometry.cutoff),
  ).toBe(true);
  expect(r.full.q.adjusted).toBeNull();
});
it("breaks incompatible trends and separates algorithm inputs", async () => {
  const r = await timeline(all, { ...config(0, 4), compareId: id(1) });
  expect(r.coverage.incompatible).toBe(2);
  expect(r.change.issues).toContain("assessments");
  expect(r.change.delta.map((x) => x.label)).toContain("Scenario assumptions");
  expect(r.full.q.status).toBe("INCOMPATIBLE_EVIDENCE_VERSION");
  expect(r.full.pressure).toBeUndefined();
});
it("restores exact selection and replay fingerprints or rejects stale references", async () => {
  const r = await timeline(all, config(0, 1, 2));
  const next = await reopen(all, JSON.parse(JSON.stringify(r.saved)));
  expect(next.checks).toEqual(r.checks);
  expect(next.checks[0].map((x) => x.status)).toEqual([
    "VERIFIED",
    "VERIFIED",
    "VERIFIED",
    "VERIFIED",
    "WITHHELD",
  ]);
  await expect(reopen(all.slice(1), r.saved)).rejects.toThrow("Unavailable");
  await expect(reopen(all, { ...r.saved, policy: "later" })).rejects.toThrow(
    "damaged",
  );
});
it("rejects changed play evidence", async () => {
  const copy = structuredClone(all);
  copy[0].report.samples[0].play.possession = "changed";
  await expect(timeline(copy, config(0))).rejects.toThrow("Geometry evidence");
});
it("retains opposed findings and does not invent attribution", () => {
  const d = dossier(all[0]);
  expect(changes(d, d, "north").attribution).toBe("UNATTRIBUTED_CHANGE");
  expect(structure(d, "north").some((c) => c.beneficiary)).toBe(true);
  expect(
    changes(d, dossier(all[1]), "north").delta.map((x) => x.label),
  ).toContain("Opponent");
});
it("holds prior catalog dates immutable even in single-game mode", async () => {
  const copy = structuredClone(all);
  copy[0].entry.priorGames[0].gameDate = "2098-01-01T00:00:00.000Z";
  await expect(timeline(copy, config(0))).rejects.toThrow("Prior receipt");
});
it("keeps shared prior games visible without doubling recent window evidence", async () => {
  const r = await timeline(all, config(0, 1, 2));
  expect(r.windowChange.shared).toHaveLength(4);
  expect(r.windowChange.leaving).toHaveLength(24);
  expect(r.windowChange.entering).toEqual([]);
  expect(r.effects.find((x) => x.method === "possession")?.defense).toBe(
    "WEAKENS",
  );
  expect(r.full.pressure?.classification).toBe("ROBUST_ACROSS_GAMES");
  expect(r.recent.pressure?.classification).toBe(
    "INSUFFICIENT_MULTI_GAME_SUPPORT",
  );
  expect(
    new Set(structure(r.anchor, "north").map((c) => c.beneficiary)),
  ).toEqual(new Set([null, "north", "tide"]));
});
