import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, describe, expect, it } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[] };
const governor = { Authorization: "Bearer synthetic-test-token", Origin: "http://localhost:5173" };

async function request(path: string, init: RequestInit = {}) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, init), bindings, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await bindings.DB.batch([
    bindings.DB.prepare("INSERT INTO max_sim_runs (id, game_id, sport, status, created_at) VALUES (?, ?, 'NBA', ?, ?)").bind("sim-old", "game 42", "COMPLETED", "2026-01-01T00:00:00Z"),
    bindings.DB.prepare("INSERT INTO max_sim_runs (id, game_id, sport, baseline_win_prob, status, created_at) VALUES (?, ?, 'NBA', 60, ?, ?)").bind("sim-latest", "game 42", "COMPLETED", "2026-01-02T00:00:00Z"),
    bindings.DB.prepare("INSERT INTO max_sim_runs (id, game_id, sport, status, created_at) VALUES (?, ?, 'NBA', ?, ?)").bind("sim-pending", "game 42", "PENDING", "2026-01-03T00:00:00Z"),
    bindings.DB.prepare("INSERT INTO max_sim_nodes (id, sim_run_id, condition, probability, impact_vector, outcome_state, depth) VALUES ('root', 'sim-latest', 'Start', 60, 'example', 'NEUTRAL', 0)"),
    bindings.DB.prepare("INSERT INTO max_sim_nodes (id, sim_run_id, parent_node_id, condition, probability, impact_vector, outcome_state, depth) VALUES ('child', 'sim-latest', 'root', 'Pass', 40, 'example', 'FAVORABLE', 1)"),
  ]);
});

describe("recorded MAX-SIM scenarios through the Portal Worker", () => {
  const path = "/api/max-sim/games/game%2042/latest";

  it("returns the latest completed run and its tree to authenticated staff", async () => {
    expect((await request(path)).status).toBe(401);
    const response = await request(path, { headers: { Authorization: "Bearer synthetic-operator-token", Origin: "http://localhost:5173" } });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      run: { id: "sim-latest", gameId: "game 42", sport: "NBA", baselineWinProb: 60 },
      rootNode: { id: "root", children: [{ id: "child", condition: "Pass" }] },
    });
  });

  it("returns the empty result, validates IDs and rejects other methods", async () => {
    const empty = await request("/api/max-sim/games/not-present/latest", { headers: governor });
    expect(empty.status).toBe(200);
    expect(await empty.json()).toEqual({ run: null, rootNode: null });
    expect((await request("/api/max-sim/games/%20/latest", { headers: governor })).status).toBe(400);
    expect((await request(path, { method: "POST", headers: governor })).status).toBe(405);
  });

  it.each([
    ["failed-only", "FAILED", null],
    ["pending-only", "PENDING", null],
    ["completed-without-nodes", "COMPLETED", "sim-completed-without-nodes"],
  ] as const)("preserves run metadata and distinguishes absent completed runs for %s", async (gameId, status, expectedId) => {
    await bindings.DB.prepare("INSERT INTO max_sim_runs (id, game_id, sport, status) VALUES (?, ?, 'NBA', ?)")
      .bind(`sim-${gameId}`, gameId, status).run();
    const direct = await request(`/api/max-sim/games/${gameId}/latest`, { headers: governor });
    expect(direct.status).toBe(200);
    const result = await direct.json();
    expect(result).toMatchObject({ run: expectedId ? { id: expectedId, gameId } : null, rootNode: null });
    const tool = await request("/api/bemax/tools/execute", {
      method: "POST", headers: { ...governor, "Content-Type": "application/json" },
      body: JSON.stringify({ toolId: "max-sim.latest", input: { gameId } }),
    });
    expect(tool.status).toBe(200);
    expect(await tool.json()).toEqual({ success: true, output: result });
  });

  it("keeps the configured Operator's staff GET separate from the Governor tool POST", async () => {
    const headers = { ...governor, Authorization: "Bearer synthetic-operator-token", "Content-Type": "application/json" };
    expect((await request(path, { headers })).status).toBe(200);
    const denied = await request("/api/bemax/tools/execute", {
      method: "POST", headers, body: JSON.stringify({ toolId: "max-sim.latest", input: { gameId: "game 42" } }),
    });
    expect(denied.status).toBe(403);
    expect(await denied.json()).not.toHaveProperty("output");
  });

  it("matches the existing BEEMAX tool result", async () => {
    const direct = await request(path, { headers: governor });
    const tool = await request("/api/bemax/tools/execute", {
      method: "POST", headers: { ...governor, "Content-Type": "application/json" },
      body: JSON.stringify({ toolId: "max-sim.latest", input: { gameId: "game 42" } }),
    });
    expect(tool.status).toBe(200);
    expect(await tool.json()).toEqual({ success: true, output: await direct.json() });
  });

  it("does not return a partial tree for malformed stored data", async () => {
    await bindings.DB.batch([
      bindings.DB.prepare("INSERT INTO max_sim_runs (id, game_id, sport) VALUES ('sim-invalid', 'invalid-tree', 'NBA')"),
      bindings.DB.prepare("INSERT INTO max_sim_nodes (id, sim_run_id, condition, probability, impact_vector, depth) VALUES ('root-a', 'sim-invalid', 'A', 50, 'example', 0)"),
      bindings.DB.prepare("INSERT INTO max_sim_nodes (id, sim_run_id, condition, probability, impact_vector, depth) VALUES ('root-b', 'sim-invalid', 'B', 50, 'example', 0)"),
    ]);
    const response = await request("/api/max-sim/games/invalid-tree/latest", { headers: governor });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Stored scenario tree is invalid" });
  });
});

it("keeps the quarterback dossier private to governors", async () => {
  const path = "/api/max-sim/quarterback";
  expect((await request(path)).status).toBe(401);
  expect((await request(path, { headers: { ...governor, Authorization: "Bearer synthetic-operator-token" } })).status).toBe(403);
  const res = await request(path, { headers: governor });
  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toContain("no-store");
  expect(await res.json()).toMatchObject({ name: "Lamar Jackson", finalTest: null, independentReview: null });
});
