import { liveGovernor } from "./session-write.js";
import { staffIdentity } from "./access.js";
import { readObject } from "./customer-auth.js";
import { providerConfig, routeProvider } from "./providers.js";
import { applyWorldAction, createProofWorld, guideResponse, worldSimulation, type ProofWorld, type WorldAction } from "../../../max-core/world/proof.js";
import type { Env } from "./types.js";

type Row = { id: string; world_name: string; player_name: string; version: number; state_json: string; updated_at?: string };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const name = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0 && value.trim().length <= 60 && !/[\u0000-\u001f\u007f]/.test(value);
function response(row: Row) {
  const world = JSON.parse(row.state_json) as ProofWorld;
  return { world, version: row.version, guideResponse: guideResponse(world) };
}
function parseAction(raw: unknown): WorldAction | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const action = raw as Record<string, unknown>;
  if (action.type === "enable-agent" && Object.keys(action).length === 1) return { type: "enable-agent" };
  if (action.type === "enter" && Object.keys(action).length === 1) return { type: "enter" };
  if (action.type === "advance" && Object.keys(action).length === 1) return { type: "advance" };
  if (Object.keys(action).length !== 2) return null;
  if (action.type === "move" && typeof action.direction === "string" && ["north", "south", "east", "west"].includes(action.direction))
    return { type: "move", direction: action.direction as "north" | "south" | "east" | "west" };
  if (action.type === "interact" && typeof action.choice === "string" && ["greet", "help"].includes(action.choice))
    return { type: "interact", choice: action.choice as "greet" | "help" };
  return null;
}
async function body(request: Request): Promise<Record<string, unknown> | Response> {
  try { return await readObject(request, 4096); }
  catch (error) { return json({ error: error instanceof Error && error.message === "Request is too large" ? "Request is too large" : "Expected a JSON object" }, error instanceof Error && error.message === "Request is too large" ? 413 : 400); }
}

export async function proofWorldsApi(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  const match = path.match(/^\/api\/proof-worlds(?:\/([a-f0-9-]{36})(?:\/(agent))?)?$/);
  if (!match) return null;
  const identity = await staffIdentity(request, env);
  if (!identity) return json({ error: "Staff sign-in required" }, 401);
  const id = match[1];
  const agent = match[2] === "agent";
  if (!id && request.method === "GET") {
    const worlds = await env.DB.prepare("SELECT id,world_name,player_name,version,state_json FROM proof_worlds WHERE owner_id=? ORDER BY updated_at DESC,id LIMIT 20").bind(identity.id).all<Row>();
    return json({ worlds: worlds.results.map(response) });
  }
  if (id && !agent && request.method === "GET") {
    const world = await env.DB.prepare("SELECT id,world_name,player_name,version,state_json,updated_at FROM proof_worlds WHERE id=? AND owner_id=?").bind(id, identity.id).first<Row>();
    return world ? json(response(world)) : json({ error: "World not found" }, 404);
  }
  if ((!id && request.method !== "POST") || (id && !agent && request.method !== "PATCH") || (agent && request.method !== "POST")) return json({ error: "Method not allowed" }, 405);
  if (identity.role !== "Governor") return json({ error: "Governor permission required" }, 403);
  const raw = await body(request);
  if (raw instanceof Response) return raw;
  const session = identity.sessionId ?? null;
  const owner = [session, session, identity.id];
  const sessionEnded = () => json({ error: "Staff sign-in required" }, 401);
  // A request body may arrive after logout. Check before replay or provider access,
  // and fence both writes in SQL against revocation during a concurrent update.
  const active = async () => !session || !!await env.DB.prepare(`SELECT 1 WHERE ${liveGovernor}`).bind(...owner).first();
  if (!await active()) return sessionEnded();
  if (!id) {
    if (Object.keys(raw).some((k) => !["name", "playerName"].includes(k)) || !name(raw.name) || !name(raw.playerName))
      return json({ error: "World and player names must be 1–60 characters" }, 400);
    const key = request.headers.get("Idempotency-Key") ?? "";
    if (!/^[!-~]{8,255}$/.test(key)) return json({ error: "A valid Idempotency-Key is required" }, 400);
    const worldName = raw.name.trim(), playerName = raw.playerName.trim();
    const newId = crypto.randomUUID();
    const world = createProofWorld(newId, worldName, playerName);
    const result = await env.DB.prepare(`INSERT INTO proof_worlds(id,owner_id,request_key,world_name,player_name,state_json)
      SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM proof_worlds WHERE owner_id=?)<20 AND ${liveGovernor}
      ON CONFLICT(owner_id,request_key) DO NOTHING`).bind(newId, identity.id, key, worldName, playerName, JSON.stringify(world), identity.id, ...owner).run();
    if (!result.meta.changes && !await active()) return sessionEnded();
    const saved = await env.DB.prepare("SELECT id,world_name,player_name,version,state_json FROM proof_worlds WHERE owner_id=? AND request_key=?").bind(identity.id, key).first<Row>();
    if (!saved) return json({ error: "World limit reached" }, 409);
    if (saved.world_name !== worldName || saved.player_name !== playerName) return json({ error: "Idempotency key was already used for different data" }, 409);
    return json({ ...response(saved), replayed: result.meta.changes === 0 }, result.meta.changes ? 201 : 200);
  }
  if (agent) {
    if (Object.keys(raw).some((key) => key !== "version") || !Number.isSafeInteger(raw.version) || (raw.version as number) < 0)
      return json({ error: "A valid world version is required" }, 400);
    const current = await env.DB.prepare("SELECT id,world_name,player_name,version,state_json FROM proof_worlds WHERE id=? AND owner_id=?").bind(id, identity.id).first<Row>();
    if (!current) return json({ error: "World not found" }, 404);
    if (current.version !== raw.version) return json({ error: "World changed; reload before retrying" }, 409);
    const world = JSON.parse(current.state_json) as ProofWorld;
    if (!world.resident.agentEnabled) return json({ error: "Enable the BEEMAX guide first" }, 409);
    // Only fixed, structured simulation facts enter the prompt; player and world names are excluded.
    const prompt = `You are the guide of a fictional simulated world. In at most two sentences, respond to the latest interaction without inventing world events or taking actions. World hour: ${world.hour}. Prior interactions: ${world.resident.visits}. Last interaction: ${world.resident.lastInteraction ?? "none"}. Reputation: ${world.resident.reputation}.`;
    try {
      if (env.BEEMAX_REASONING_PROVIDER !== "workers-ai") return json({ error: "BEEMAX guide is not configured for free-tier inference" }, 503);
      const provider = providerConfig(env).find((item) => item.type === "workers-ai" && item.enabled && item.credentialConfigured);
      if (!provider || !provider.models[0]) return json({ error: "BEEMAX guide provider is not configured" }, 503);
      const result = await routeProvider(env, "reasoning", provider.models[0], { messages: [{ role: "user", content: prompt }] }, crypto.randomUUID(), provider.id, { actorId: identity.id, conversationId: id });
      const output = typeof result.output === "string" ? result.output : result.output && typeof result.output === "object" && "text" in result.output ? result.output.text : undefined;
      if (typeof output !== "string" || !output.trim() || output.length > 4000) return json({ error: "BEEMAX guide returned an invalid response" }, 503);
      return json({ response: output.trim(), basedOnVersion: current.version });
    } catch {
      return json({ error: "BEEMAX guide is unavailable; check provider configuration and daily capacity" }, 503);
    }
  }
  if (Object.keys(raw).some((k) => !["version", "action"].includes(k)) || !Number.isSafeInteger(raw.version) || (raw.version as number) < 0)
    return json({ error: "A valid world version and action are required" }, 400);
  const action = parseAction(raw.action);
  if (!action) return json({ error: "Invalid world action" }, 400);
  const current = await env.DB.prepare("SELECT id,world_name,player_name,version,state_json,updated_at FROM proof_worlds WHERE id=? AND owner_id=?").bind(id, identity.id).first<Row>();
  if (!current) return json({ error: "World not found" }, 404);
  if (current.version !== raw.version) return json({ error: "World changed; reload before retrying" }, 409);
  let updated = JSON.parse(current.state_json) as ProofWorld;
  if (action.type === "enter") {
    const lastUpdate = Date.parse(`${current.updated_at!.replace(" ", "T")}Z`);
    if (!Number.isFinite(lastUpdate) || lastUpdate > Date.now() + 60_000) return json({ error: "World clock is unavailable" }, 503);
    // One simulated hour per elapsed real hour, up to seven days per return.
    // No background execution is claimed; catch-up happens on this explicit request.
    const elapsedHours = Math.min(168, Math.max(0, Math.floor((Date.now() - lastUpdate) / 3_600_000)));
    if (elapsedHours === 0) return json(response(current));
    for (let i = 0; i < elapsedHours; i++) updated = worldSimulation.advance(updated);
  } else updated = applyWorldAction(updated, action);
  const saved = await env.DB.prepare(`UPDATE proof_worlds SET state_json=?, version=version+1, updated_at=CURRENT_TIMESTAMP
    WHERE id=? AND owner_id=? AND version=? AND ${liveGovernor} RETURNING id,world_name,player_name,version,state_json`).bind(JSON.stringify(updated), id, identity.id, current.version, ...owner).first<Row>();
  if (!saved && !await active()) return sessionEnded();
  return saved ? json(response(saved)) : json({ error: "World changed; reload before retrying" }, 409);
}
