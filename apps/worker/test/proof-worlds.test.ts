import { signStaffJwt } from "../src/staff-jwt";
import { applyD1Migrations, createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import Ajv2020 from "ajv/dist/2020.js";
import { sha256 } from "../src/access";
import worker from "../src/index";
import { applyWorldAction, createProofWorld } from "../../../max-core/world/proof";
import type { Env } from "../src/types";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: D1Migration[]; TEST_ROLLBACKS: Record<string, string>; TEST_OPENAPI: string };
const governor = { Authorization: "Bearer synthetic-test-token", Origin: "http://localhost:5173" };
const operator = { Authorization: "Bearer synthetic-operator-token", Origin: "http://localhost:5173" };
let otherEnv: Env;
async function request(path: string, init: RequestInit = {}, testEnv: Env = bindings) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(`https://portal.test${path}`, init), testEnv, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
const create = (name = "Crossroads", key = "world-test-key") => ({ method: "POST", headers: { ...governor, "Idempotency-Key": key }, body: JSON.stringify({ name, playerName: "Explorer" }) });
const update = (version: number, action: unknown) => ({ method: "PATCH", headers: governor, body: JSON.stringify({ version, action }) });
beforeAll(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  otherEnv = { ...bindings, STAFF_CREDENTIALS: JSON.stringify([{ id: "other", role: "Governor", tokenSha256: await sha256("other-world-owner") }]) };
});
afterEach(() => { vi.restoreAllMocks(); });
describe("persistent world proof", () => {
  it("rejects a Governor session revoked while the mutation body is arriving", async () => {
    const runtime = { ...bindings, STAFF_JWT_SECRET: "synthetic-only-signing-key-at-least-32-characters" };
    const sessionId = crypto.randomUUID();
    const now = Date.now();
    await bindings.DB.prepare("INSERT INTO staff_sessions(id,user_id,role,created_at,expires_at) VALUES(?,?,'Governor',?,?)")
      .bind(sessionId, "governor", now, now + 60000).run();
    const token = await signStaffJwt(runtime, { userId: "governor", role: "Governor", sessionId, tokenId: crypto.randomUUID() });
    const init = create("Revocation", "revocation-test");
    const headers = { ...init.headers, Authorization: "Bearer " + token };
    const created = await request("/api/proof-worlds", { ...init, headers }, runtime);
    expect(created.status).toBe(201);
    const { world } = await created.json() as { world: { id: string } };
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        await bindings.DB.prepare("UPDATE staff_sessions SET revoked_at=? WHERE id=?").bind(Date.now(), sessionId).run();
        controller.enqueue(new TextEncoder().encode(update(0, { type: "advance" }).body));
        controller.close();
      },
    }, { highWaterMark: 0 });
    const result = await request("/api/proof-worlds/" + world.id, { method: "PATCH", headers, body }, runtime);
    expect(result.status).toBe(401);
    expect(await bindings.DB.prepare("SELECT version FROM proof_worlds WHERE id=?").bind(world.id).first("version")).toBe(0);
  });

  it("blocks unauthorized access and isolates owners", async () => {
    expect((await request("/api/proof-worlds")).status).toBe(401);
    expect((await request("/api/proof-worlds", { ...create(), headers: operator })).status).toBe(403);
    const created = await request("/api/proof-worlds", create());
    expect(created.status).toBe(201);
    const { world } = await created.json() as { world: { id: string } };
    expect((await request(`/api/proof-worlds/${world.id}`, { headers: { Authorization: "Bearer other-world-owner" } }, otherEnv)).status).toBe(404);
    expect((await request(`/api/proof-worlds/${world.id}`, { ...update(0, { type: "advance" }), headers: { Authorization: "Bearer other-world-owner" } }, otherEnv)).status).toBe(404);
    expect((await request("/api/proof-worlds", create())).status).toBe(200);
    expect((await request("/api/proof-worlds", create("Different"))).status).toBe(409);
  });
  it("stores interactions and advances, and rejects stale or invalid mutations", async () => {
    const created = await request("/api/proof-worlds", create("Second", "second-world-key"));
    const { world } = await created.json() as { world: { id: string } };
    const path = `/api/proof-worlds/${world.id}`;
    const mutations = await Promise.all([request(path, update(0, { type: "interact", choice: "help" })), request(path, update(0, { type: "interact", choice: "help" }))]);
    expect(mutations.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await request(path, update(1, { type: "move", direction: "outside" }))).status).toBe(400);
    expect((await request(path, update(1, { type: "move", direction: ["north"] }))).status).toBe(400);
    expect((await request(path, update(1, { type: "advance", extra: true }))).status).toBe(400);
    expect((await request(path, update(1, { type: "advance" }))).status).toBe(200);
    const loaded = await request(path, { headers: governor });
    expect(loaded.headers.get("Cache-Control")).toBe("no-store");
    const result = await loaded.json();
    const spec = JSON.parse(bindings.TEST_OPENAPI) as { components: unknown };
    const validate = new Ajv2020({ strict: false, validateFormats: false }).compile({ $ref: "#/components/schemas/ProofWorldResponse", components: spec.components });
    expect(validate(result), JSON.stringify(validate.errors)).toBe(true);
    const saved = result as { world: { hour: number; resident: { visits: number; reputation: number } }; guideResponse: string; version: number };
    expect(saved.version).toBe(2);
    expect(saved.world.hour).toBe(9);
    expect(saved.world.resident).toMatchObject({ visits: 1, reputation: 2 });
    expect(saved.guideResponse).toContain("remember your help");
  });
  it("catches up the clock once after a return and preserves memory", async () => {
    const created = await request("/api/proof-worlds", create("Return", "return-world-key"));
    const { world } = await created.json() as { world: { id: string } };
    const path = `/api/proof-worlds/${world.id}`;
    expect((await request(path, update(0, { type: "interact", choice: "help" }))).status).toBe(200);
    await bindings.DB.prepare("UPDATE proof_worlds SET updated_at=datetime('now','-3 hours','-1 second') WHERE id=?").bind(world.id).run();
    const result = await request(path, update(1, { type: "enter" }));
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ version: 2, world: { hour: 11, resident: { visits: 1, lastInteraction: "help" } } });
    expect((await request(path, update(1, { type: "enter" }))).status).toBe(409);
    const immediate = await request(path, update(2, { type: "enter" }));
    expect(await immediate.json()).toMatchObject({ version: 2, world: { hour: 11 } });
    await bindings.DB.prepare("UPDATE proof_worlds SET updated_at=datetime('now','-10 days') WHERE id=?").bind(world.id).run();
    expect(await (await request(path, update(2, { type: "enter" }))).json()).toMatchObject({ version: 3, world: { hour: 179 } });
  });
  it("uses stored interaction memory for an explicitly enabled AI guide and fails closed", async () => {
    const model = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";
    const configured = { ...bindings, BEEMAX_REASONING_PROVIDER: "workers-ai", BEEMAX_REASONING_MODEL: model,
      BEEMAX_MAX_BILLED_USD: "0.00", BEEMAX_DAILY_FREE_NEURON_LIMIT: "9000", CLOUDFLARE_ACCOUNT_ID: "a".repeat(32), CLOUDFLARE_API_TOKEN: "synthetic-ai-token" } as Env;
    const send = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const prompt = JSON.parse(String(init?.body)).messages[0].content as string;
      expect(prompt).toContain("Last interaction: help");
      expect(prompt).toContain("Prior interactions: 1");
      expect(prompt).not.toContain("Private World");
      expect(prompt).not.toContain("Explorer");
      return Response.json({ model, choices: [{ message: { content: "I remember your help." } }], usage: { prompt_tokens: 20, completion_tokens: 5 } });
    });
    const created = await request("/api/proof-worlds", create("Private World", "agent-world-key"));
    const { world } = await created.json() as { world: { id: string } };
    const path = `/api/proof-worlds/${world.id}`;
    const ask = (version: number, headers: Record<string, string> = governor) => ({ method: "POST", headers, body: JSON.stringify({ version }) });
    expect((await request(`${path}/agent`, ask(0), configured)).status).toBe(409);
    expect((await request(`${path}/agent`, ask(0, operator), configured)).status).toBe(403);
    expect(send).not.toHaveBeenCalled();
    expect((await request(path, update(0, { type: "interact", choice: "help" }))).status).toBe(200);
    expect((await request(path, update(1, { type: "enable-agent" }))).status).toBe(200);
    expect((await request(`${path}/agent`, ask(2), { ...configured, CLOUDFLARE_API_TOKEN: undefined })).status).toBe(503);
    expect(send).not.toHaveBeenCalled();
    const result = await request(`${path}/agent`, ask(2), configured);
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ response: "I remember your help.", basedOnVersion: 2 });
    expect(send).toHaveBeenCalledOnce();
    const restored = await (await request(path, { headers: governor })).json() as { world: { resident: { agentEnabled?: boolean; lastInteraction: string } }; version: number };
    expect(restored).toMatchObject({ version: 2, world: { resident: { agentEnabled: true, lastInteraction: "help" } } });
    expect((await request(`${path}/agent`, ask(1), configured)).status).toBe(409);
    expect(send).toHaveBeenCalledOnce();
    send.mockResolvedValueOnce(Response.json({ error: "secret upstream detail" }, { status: 503 }));
    const failed = await request(`${path}/agent`, ask(2), configured);
    expect(failed.status).toBe(503);
    expect(JSON.stringify(await failed.json())).not.toContain("secret upstream detail");
    expect(await (await request(path, { headers: governor })).json()).toMatchObject({ version: 2, world: { resident: { visits: 1, agentEnabled: true } } });
  });
  it("guards rollback while worlds exist and reapplies after data is cleared", async () => {
    await expect(bindings.DB.exec(bindings.TEST_ROLLBACKS["0039_proof_worlds"]!)).rejects.toThrow();
    await bindings.DB.prepare("DELETE FROM proof_worlds WHERE owner_id='governor'").run();
    await bindings.DB.exec(bindings.TEST_ROLLBACKS["0039_proof_worlds"]!);
    await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
    expect((await request("/api/proof-worlds", create("After rollback", "rollback-test-key"))).status).toBe(201);
  });
  it("uses bounded movement and does not mutate the input model", () => {
    const initial = createProofWorld("test", "World", "Player");
    const moved = applyWorldAction(initial, { type: "move", direction: "west" });
    const blocked = applyWorldAction(moved, { type: "move", direction: "west" });
    expect(initial.player.position).toEqual({ x: 1, y: 1 });
    expect(moved.player.position).toEqual({ x: 0, y: 1 });
    expect(blocked.player.position).toEqual({ x: 0, y: 1 });
    expect(blocked.player.velocity).toEqual({ x: 0, y: 0 });
    const obstacle = { ...initial, player: { ...initial.player, position: { x: 2, y: 3 } } };
    expect(applyWorldAction(obstacle, { type: "move", direction: "east" }).player.position).toEqual({ x: 2, y: 3 });
  });
});
