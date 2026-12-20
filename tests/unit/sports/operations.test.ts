import { expect, test } from "vitest";
import {
  researchCI,
  dimensions,
  type Dimension,
  type Measurement,
} from "../../../services/sports-data/sicm-research";
import { rehearsalSource } from "../../../services/sports-data/studio/rehearsal";
import {
  openGame,
  restore,
  saveView,
} from "../../../services/sports-data/studio/workspace";
import { sportsReview } from "../../../apps/worker/src/routes/sports-review";

test("measured panels use inverse FR and CP; every signal needs distinct evidence", () => {
  const values = Object.fromEntries(
    dimensions.map((key, i) => [
      key,
      {
        status: "MEASURED",
        score: [4, 3, 2, 4, 1, 5][i],
        evidence: [key + "1", key + "2"],
      },
    ]),
  ) as Record<Dimension, Measurement>;
  expect(researchCI(values)).toBe(23);
  for (const key of dimensions) {
    const partial = { ...values };
    Reflect.deleteProperty(partial, key);
    expect(researchCI(partial)).toBeNull();
    for (const change of [
      { status: "CONFLICTING_EVIDENCE" },
      { status: "INSUFFICIENT_EVIDENCE" },
      { status: "UNAVAILABLE" },
      { score: 0 },
      { score: 6 },
      { score: 1.2 },
      { score: null },
      { score: NaN },
      { evidence: ["id", "id"] },
      { evidence: ["id", " "] },
      { evidence: ["id", " id"] },
      { evidence: ["id", null] },
      { evidence: "id" },
    ]) {
      expect(
        researchCI({ ...values, [key]: { ...values[key], ...change } }),
      ).toBeNull();
    }
  }
});

test("Desk reproduces FRR synthetic evidence and replay without issuing a forecast", async () => {
  const source = await rehearsalSource();
  const view = await openGame(source, 42, "behind");
  expect(view.digest).toBe(
    "db1934a1c7165a0a8e79526466ec8e91f6e3c180377ab3c92764dd4cee668cc0",
  );
  expect(view.cut.included.map((p) => p.packet.revision)).toEqual([
    1, 1, 1, 1, 1, 1,
  ]);
  expect(view.run.panels.map((p) => p.ci)).toEqual([20, 18]);
  expect(view.tape?.states).toHaveLength(4);
  expect(view.gate).toMatchObject({ action: "ABSTAIN", gradeEligible: false });
  const saved = await saveView("ops", view);
  await expect(
    restore([source], JSON.stringify({ ...saved, digest: "stale" })),
  ).rejects.toThrow();
  await expect(
    openGame({ ...source, cutoff: source.game.start }, 42, "behind"),
  ).rejects.toThrow();
});

test("review denies missing identity, staff without Governor role, missing grant, stale snapshot and no monitor; audits each denial", async () => {
  const audit: unknown[] = [];
  const db = {
    prepare(sql: string) {
      if (sql.includes("INSERT INTO sports_review_audit"))
        return {
          bind: (...args: unknown[]) => ({
            run: async () => audit.push(args.at(-1)),
          }),
        };
      if (sql.includes("FROM sports_review_grants"))
        return {
          bind: () => ({
            all: async () => ({
              results: [{ id: "g", tenant: "team", snapshot: "s", monitor: 0 }],
            }),
          }),
        };
      throw Error("Unexpected operation");
    },
  } as unknown as Parameters<typeof sportsReview>[1];
  const check = async (role: string, tenant = "team", snapshot = "s") =>
    (
      await sportsReview(
        new Request(
          "https://portal.test/api/sports/research/monitor?grant=g&tenant=" +
            tenant +
            "&snapshot=" +
            snapshot,
        ),
        db,
        role ? { id: "demo", role } : null,
      )
    ).status;
  expect(await check("")).toBe(401);
  expect(await check("Operator")).toBe(403);
  expect(await check("Governor", "other")).toBe(403);
  expect(await check("Governor", "team", "old")).toBe(409);
  expect(await check("Governor")).toBe(403);
  expect(audit).toEqual([401, 403, 403, 409, 403]);
});
