import { applyD1Migrations, env, reset } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeEach, it, expect } from "vitest";
import type { Env } from "../src/types";
import {
  reconcileSports,
  inventory,
  reconcileInventory,
} from "../src/sports-reconciliation";
import { mixed, adapter } from "./sports-reconciliation.fixture";
import { bemaxCommandsApi } from "../src/routes/bemax-commands";
import { sportsApi } from "../src/routes/sports";
const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const db = bindings.DB;
beforeEach(async () => {
  await reset();
  await applyD1Migrations(db, bindings.TEST_MIGRATIONS);
  await mixed(bindings);
});
it("reconciles synthetic history without inventing evidence or changing any source row", async () => {
  const before = await inventory(db);
  const report = await reconcileSports(db);
  console.log("synthetic", report.counts, report.accuracy);
  const get = (id: string) =>
    report.records.find((r) => r.assessmentId === id)!;
  expect(get("run")).toMatchObject({
    status: "COMPLETE",
    corrected: true,
    projection: "CURRENT",
  });
  expect(get("run").revisions.map((r) => r.winCorrect)).toEqual([1, 0, 1]);
  expect(get("pending")).toMatchObject({
    status: "INCOMPLETE",
    recovery: "DERIVED_METADATA_ONLY",
    derivedHash:
      "80974d2fb6038dcdad59215339465df7603c4b646bc4ff36145613b6f0386c20",
  });
  expect(get("skip").status).toBe("ABSTENTION");
  expect(get("stale").findings).toContain("stale");
  expect(get("missing").findings).toContain("missing");
  expect(get("wrong-game").conflicts).toContain("assessment identity");
  expect(get("no-input").missing).toContain("simulation inputs");
  expect(get("bad-source").invalid).toContain("evidence");
  expect(get("bad-output").invalid).toContain("output");
  expect(
    report.records
      .filter((r) => r.status === "LEGACY_NO_EVIDENCE")
      .map((r) => r.assessmentId),
  ).toEqual([null, null]);
  expect(
    report.records.some(
      (r) =>
        r.status === "MISSING_REFERENCE" &&
        r.missing.includes("evidence assessment"),
    ),
  ).toBe(true);
  expect(
    report.records
      .filter((r) => r.recovery === "RECOVERY_BLOCKED")
      .every((r) => r.derivedHash === null),
  ).toBe(true);
  expect(report.accuracy.sampleSize).toBe(9);
  expect(before.sports_grade_revisions).toHaveLength(23);
  const next = await reconcileSports(db);
  expect(next.executionId).not.toBe(report.executionId);
  expect(next.digest).toBe(report.digest);
  expect(next.records).toEqual(report.records);
  expect(await inventory(db)).toEqual(before);
});
it("quarantines duplicate, orphan, predecessor, projection and confirmation defects in detached restore candidates", async () => {
  const source = await inventory(db);
  const id = source.sports_pregame_assessments.find(
    (a) => a.id === "run",
  )!.prediction_version_id;
  const check = async (change: (data: typeof source) => void) => {
    const copy = structuredClone(source);
    change(copy);
    const row = (await reconcileInventory(db, copy)).records.find(
      (r) => r.id === id,
    )!;
    expect(row.recovery).toBe("RECOVERY_BLOCKED");
    return row;
  };
  expect(
    (
      await check((d) =>
        d.sports_prediction_versions.push(
          d.sports_prediction_versions.find((v) => v.id === id)!,
        ),
      )
    ).conflicts,
  ).toContain("duplicate version identity");
  expect(
    (
      await check((d) => {
        d.sports_result_revisions = d.sports_result_revisions.filter(
          (r) => r.id !== "r2",
        );
      })
    ).missing,
  ).toContain("orphan grade r2");
  expect(
    (
      await check((d) => {
        d.sports_result_revisions.find((r) => r.id === "r3")!.previous_id =
          null;
      })
    ).conflicts,
  ).toContain("result predecessor r3");
  expect(
    (
      await check((d) => {
        d.sports_accuracy_current.find(
          (g) => g.prediction_version_id === id,
        )!.win_correct = 0;
      })
    ).projection,
  ).toBe("CONFLICT");
  expect(
    (
      await check((d) => {
        d.bemax_command_events = d.bemax_command_events.filter(
          (e) => e.event_type !== "confirmed",
        );
      })
    ).authorization,
  ).toBe("INCOMPLETE");
  expect(await inventory(db)).toEqual(source);
});
it("aborts a scan without accepting partial findings and rolls back injected write failures", async () => {
  const before = await inventory(db);
  const controller = new AbortController();
  const scan = reconcileSports(db, controller.signal);
  controller.abort();
  await expect(scan).rejects.toThrow();
  await expect(
    db.batch([
      db.prepare("UPDATE sports_games SET home_score=99 WHERE id='research'"),
      db.prepare("DELETE FROM sports_grade_revisions"),
    ]),
  ).rejects.toThrow(/Immutable/);
  expect(await inventory(db)).toEqual(before);
  expect((await reconcileSports(db)).counts.complete).toBe(1);
});
it("requires a local Governor for audited inspection and matches Portal current-only totals", async () => {
  const get = (token: string, local = true) =>
    bemaxCommandsApi(
      new Request("https://portal.test/api/bemax/commands/preview", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ command: "show sports reconciliation" }),
      }),
      bindings,
      local ? adapter : undefined,
    );
  expect((await get("synthetic-operator-token"))?.status).toBe(403);
  expect((await get("synthetic-test-token", false))?.status).toBe(400);
  const report = await (await get("synthetic-test-token"))!.json<
    Awaited<ReturnType<typeof reconcileSports>>
  >();
  expect(report.digest).toBe((await reconcileSports(db)).digest);
  const audit = await db
    .prepare(
      "SELECT details_json FROM bemax_command_events WHERE tool_id='sports.reconciliation'",
    )
    .first<string>("details_json");
  expect(JSON.parse(audit!)).toEqual({
    executionId: report.executionId,
    digest: report.digest,
  });
  const response = await sportsApi(
    new Request("https://portal.test/api/sports/accuracy"),
    bindings,
  );
  expect(await response?.json()).toMatchObject({
    sampleSize: 9,
    winAccuracy: report.accuracy.winRate,
  });
});
