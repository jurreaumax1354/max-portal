import { env, reset, applyD1Migrations } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { it, expect, beforeEach, describe } from "vitest";
import type { Env } from "../src/types";
import { charge, measureJson, byteLimits } from "../src/sports-bytes";
import { canonical, capturePregame } from "../src/sports-pregame";
import { installScanFixture, checkpoint } from "../src/sports-scan";
import {
  retentionSchema,
  scanWithRetry,
  retireEmptyFailure,
} from "../src/sports-scan-policy";
import { mixed } from "./sports-reconciliation.fixture";
import { setup, abstain, observation } from "./sports-pregame.fixture";
import { churn } from "./sports-budget.fixture";
const local = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] },
  db = local.DB;
const utf8 = (s: string) => new TextEncoder().encode(s).length;
for (const key of Object.keys(byteLimits) as (keyof typeof byteLimits)[]) {
  it(`charges below, at and above ${key} byte ceiling including UTF-8, escapes and nesting`, () => {
    const sample = { a: ["é", "🚦", "\n", '"', "\\"], z: "" };
    for (const delta of [-1, 0, 1]) {
      const size = byteLimits[key] + delta;
      const obj = { ...sample, z: "x".repeat(size - utf8(canonical(sample))) };
      const text = canonical(obj);
      expect(utf8(text)).toBe(size);
      if (delta > 0) {
        expect(() => measureJson(key, obj)).toThrow(/limit exceeded/);
        expect(() => charge(key, text.slice(4), 4)).toThrow(/limit exceeded/);
      } else {
        expect(measureJson(key, obj)).toBe(size);
        expect(charge(key, text.slice(4), 4)).toBe(size);
      }
    }
  });
}
describe("isolated persistence", () => {
  beforeEach(async () => {
    await reset();
    await applyD1Migrations(db, local.TEST_MIGRATIONS);
    await installScanFixture(db);
    await db.batch(retentionSchema.map((q) => db.prepare(q)));
  });
  const count = async (table: string) =>
    db.prepare(`SELECT count(*) n FROM ${table}`).first("n");
  it("preserves small, medium and exact-limit observations; rejects oversized, deeply nested and invalid evidence before capture", async () => {
    await setup(db);
    const add = (id: string, payload: unknown) =>
      capturePregame(local, {
        ...abstain,
        id,
        observations: [{ ...observation, payload }],
      });
    for (const size of [64, 8192, 32767, 32768])
      await add(`test${size}`, "a".repeat(size - 2));
    await expect(add("bad", "a".repeat(32767))).rejects.toThrow(
      /evidence byte/,
    );
    await expect(add("invalid", NaN)).rejects.toThrow(/JSON/);
    await expect(
      add(
        "deep",
        Array.from({ length: 50 }).reduce((v) => [v], 0 as unknown),
      ),
    ).rejects.toThrow(/depth/);
    expect(await count("sports_pregame_assessments")).toBe(4);
    expect((await scanWithRetry(db, 4)).status).toBe("published");
  });
  it("refuses an oversized linked collection independent of count, preserving source data", async () => {
    await mixed(local);
    await db
      .prepare(
        `INSERT INTO bemax_command_events SELECT 'large',proposal_id,actor_id,tool_id,'read',?,created_at FROM bemax_command_events WHERE proposal_id IS NOT NULL LIMIT 1`,
      )
      .bind(JSON.stringify("x".repeat(byteLimits.dependencies)))
      .run();
    const job = await scanWithRetry(db, 16, undefined, "oversize");
    expect(job.attempts[0].reason).toMatch(/dependencies byte/);
    expect(await count("scan_pages")).toBe(0);
    expect(await count("scan_publications")).toBe(0);
    expect(await count("bemax_command_events")).toBe(7);
  });
  it("fails safely on corrupted persisted JSON", async () => {
    await mixed(local);
    await db.prepare("DROP TRIGGER sports_pregame_no_update").run();
    await db
      .prepare(
        `UPDATE sports_pregame_assessments SET snapshot='null' WHERE id='run'`,
      )
      .run();
    const job = await scanWithRetry(db, 16);
    expect(job.status).toBe("failed");
    expect(await count("scan_publications")).toBe(0);
  });
  it("rejects oversized page or streamed final summary even with few rows", async () => {
    await setup(db);
    const gameId = "x".repeat(9000);
    await db
      .prepare(
        `INSERT INTO sports_games(id,league_id,home_team_id,away_team_id,game_date,season) VALUES(?,'league_nfl','h','a','2099-02-01T00:00:00.000Z',2099)`,
      )
      .bind(gameId)
      .run();
    for (let i = 0; i < 16; i++)
      await capturePregame(local, {
        ...abstain,
        gameId,
        id: `large-${i}`,
        observations: [],
      });
    for (const [size, reason] of [
      [16, "page"],
      [4, "findings"],
    ] as const) {
      const job = await scanWithRetry(db, size);
      expect(job.status).toBe("failed");
      expect(job.attempts[0].reason).toBe(`${reason} byte limit exceeded`);
    }
    expect(await count("scan_publications")).toBe(0);
  });
  it("pins durable attempts through overlapping recovery, mismatched config and cleanup", async () => {
    await mixed(local);
    const recover = () =>
      scanWithRetry(db, 4, async () => churn(db), "persistent");
    const results = await Promise.all([recover(), recover(), recover()]);
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
    expect(results[0].status).toBe("abandoned");
    expect(await count("scan_runs")).toBe(3);
    expect(await count("scan_abandoned")).toBe(1);
    const first = results[0].attempts[0];
    await expect(
      retireEmptyFailure(db, first.id, first.checksum),
    ).rejects.toThrow();
    expect(await checkpoint(db, first.id)).toEqual(first);
    await expect(scanWithRetry(db, 8, undefined, "persistent")).rejects.toThrow(
      /mismatch/,
    );
    const success = () => scanWithRetry(db, 4, undefined, "stable");
    const [a, b] = await Promise.all([success(), success()]);
    expect(a).toEqual(b);
    expect(a.status).toBe("published");
    expect(await count("scan_publications")).toBe(1);
  });
});
