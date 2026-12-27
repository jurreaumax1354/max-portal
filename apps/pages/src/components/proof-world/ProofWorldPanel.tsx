import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { ProofWorld, WorldAction } from "../../../../../max-core/world/proof";
import { api, type ApiError } from "../../api/client";
import "./proof-world.css";
import { useGovernor } from "../../layouts/GovernorLayout";
import { isString, useTabDraft } from "../../hooks/useTabDraft";
const WorldScene = lazy(() => import("./WorldScene"));
type WorldResponse = { world: ProofWorld; version: number; guideResponse: string };

export default function ProofWorldPanel({ canWrite }: { canWrite: boolean }) {
  const { actorId } = useGovernor();
  const scope = `staff:${actorId}`;
  const [worlds, setWorlds] = useState<WorldResponse[]>([]);
  const [selected, setSelected, selectedFailed] = useTabDraft(scope, "world-selected", "", isString);
  const [worldName, setWorldName, worldFailed] = useTabDraft(scope, "world-name", "", isString);
  const [playerName, setPlayerName, playerFailed] = useTabDraft(scope, "world-player-name", "", isString);
  const [view, setView] = useState<"map" | "3d">("map");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [agentReply, setAgentReply] = useState<{ text: string; version: number } | null>(null);
  const inFlight = useRef(false);
  const validKey = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
  const [createKey, setCreateKey, keyFailed] = useTabDraft(scope, "world-create-key", crypto.randomUUID(), validKey);
  const current = worlds.find((item) => item.world.id === selected);
  const load = useCallback(async () => {
    const data = await api<{ worlds: WorldResponse[] }>("/api/proof-worlds");
    setWorlds(data.worlds);
    setSelected((id) => data.worlds.some((item) => item.world.id === id) ? id : data.worlds[0]?.world.id ?? "");
  }, [setSelected]);
  useEffect(() => { void load().catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load worlds")); }, [load]);
  async function create(event: React.FormEvent) {
    event.preventDefault(); if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError("");
    setCreateKey(createKey);
    try {
      const result = await api<WorldResponse>("/api/proof-worlds", { method: "POST", headers: { "Idempotency-Key": createKey }, body: JSON.stringify({ name: worldName, playerName }) });
      setCreateKey(crypto.randomUUID()); setWorldName(""); setPlayerName("");
      setWorlds((items) => [result, ...items.filter((item) => item.world.id !== result.world.id)]); setSelected(result.world.id);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create world"); }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function act(action: WorldAction) {
    if (!current || inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(""); setAgentReply(null);
    try {
      const result = await api<WorldResponse>(`/api/proof-worlds/${current.world.id}`, { method: "PATCH", body: JSON.stringify({ version: current.version, action }) });
      setWorlds((items) => items.map((item) => item.world.id === result.world.id ? result : item));
    } catch (e) {
      setError((e as ApiError)?.status === 409 ? "World changed in another session. Reloading its latest state." : e instanceof Error ? `${e.message}. Reload before retrying if the outcome is unknown.` : "Unable to update world.");
      if ((e as ApiError)?.status === 409) await load().catch(() => setError("Unable to reload world. Refresh before retrying."));
    } finally { inFlight.current = false; setBusy(false); }
  }
  async function askGuide() {
    if (!current || inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(""); setAgentReply(null);
    try {
      const result = await api<{ response: string; basedOnVersion: number }>(`/api/proof-worlds/${current.world.id}/agent`, { method: "POST", body: JSON.stringify({ version: current.version }) });
      setAgentReply({ text: result.response, version: result.basedOnVersion });
    } catch (e) {
      setError((e as ApiError)?.status === 409 ? "World changed or guide is not enabled. Reload and try again." : e instanceof Error ? `${e.message}. If the request outcome is unknown, check provider usage before retrying.` : "Unable to reach BEEMAX guide.");
      if ((e as ApiError)?.status === 409) await load().catch(() => setError("Unable to reload world. Refresh before retrying."));
    } finally { inFlight.current = false; setBusy(false); }
  }
  const world = current?.world;
  return <section className="proof-world" aria-labelledby="proof-world-title">
    <div className="proof-world__header"><div><span className="max-games__eyebrow">PERSISTENT WORLD PROTOTYPE</span><h2 id="proof-world-title">World lab</h2></div><p>Explore a fictional world saved to your staff account. The guide can use BEEMAX when a free-tier provider is configured.</p></div>
    {canWrite && <form className="proof-world__create" onSubmit={(event) => void create(event)}>
      <label>World name <input maxLength={60} required value={worldName} onChange={(e) => { setWorldName(e.target.value); setCreateKey(crypto.randomUUID()); }} /></label>
      <label>Player name <input maxLength={60} required value={playerName} onChange={(e) => { setPlayerName(e.target.value); setCreateKey(crypto.randomUUID()); }} /></label>
      <button disabled={busy}>Create world</button>
    </form>}
    {!canWrite && <p>Governor access is needed to create or change a world.</p>}
    {error && <p role="alert">{error}</p>}
    {(selectedFailed || worldFailed || playerFailed || keyFailed) && <p role="alert">Draft recovery is unavailable. Check existing worlds before retrying after a reload.</p>}
    {worlds.length > 0 && <label>Choose a world <select value={selected} onChange={(e) => { setSelected(e.target.value); setAgentReply(null); }}>{worlds.map(({ world: w }) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>}
    {world && <div className="proof-world__layout">
      <div><div className="proof-world__views"><button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}>2D map</button><button type="button" aria-pressed={view === "3d"} onClick={() => setView("3d")}>3D view</button></div>
        {view === "map" ? <div className="proof-world__map" role="img" aria-label={`Map: ${world.player.name} at ${world.player.position.x}, ${world.player.position.y}; guide at ${world.resident.position.x}, ${world.resident.position.y}`}>
          {Array.from({ length: 49 }, (_, i) => { const x = i % 7, y = Math.floor(i / 7); const player = x === world.player.position.x && y === world.player.position.y; const guide = x === world.resident.position.x && y === world.resident.position.y; return <span className={x === 3 && y === 3 ? "obstacle" : ""} key={i}>{player && guide ? "● ◆" : player ? "●" : guide ? "◆" : ""}</span>; })}
        </div> : <Suspense fallback={<p>Loading 3D view…</p>}><WorldScene world={world} /></Suspense>}
        <p>● {world.player.name}　◆ Guide　■ obstacle</p>
        <div className="proof-world__controls" aria-label="Player movement">{(["north", "west", "south", "east"] as const).map((direction) => <button type="button" key={direction} disabled={busy || !canWrite} onClick={() => void act({ type: "move", direction })}>Move {direction}</button>)}</div>
      </div>
      <div className="proof-world__status"><h3>{world.name}</h3><p>SIMULATED · MAX-VIRTUAL · World {world.id} · Version {current.version}</p><p>World hour: <strong>{world.hour}</strong> · {world.hour % 24 >= 6 && world.hour % 24 < 18 ? "Day" : "Night"}</p><p>Player position: {world.player.position.x}, {world.player.position.y}</p><p>Guide relationship: {world.resident.visits} interactions · faction reputation {world.resident.reputation}</p><p><strong>Guide:</strong> {current.guideResponse}</p>
        <div className="proof-world__controls"><button disabled={busy || !canWrite} onClick={() => void act({ type: "enter" })}>Enter / catch up</button><button disabled={busy || !canWrite} onClick={() => void act({ type: "interact", choice: "greet" })}>Greet guide</button><button disabled={busy || !canWrite} onClick={() => void act({ type: "interact", choice: "help" })}>Help guide</button><button disabled={busy || !canWrite} onClick={() => void act({ type: "advance" })}>Advance one hour</button></div>
        <div className="proof-world__controls">{!world.resident.agentEnabled ? <button disabled={busy || !canWrite} onClick={() => void act({ type: "enable-agent" })}>Enable BEEMAX guide</button> : <button disabled={busy || !canWrite} onClick={() => void askGuide()}>Ask BEEMAX guide</button>}</div>
        {agentReply && <p aria-live="polite"><strong>BEEMAX guide (world version {agentReply.version}):</strong> {agentReply.text}</p>}
        <p>BEEMAX receives the world clock and saved interaction counts, not the world or player name. Responses are suggestions and are not stored as world changes.</p>
        <h4>Recent events</h4><ol>{world.events.map((entry, i) => <li key={`${i}-${entry}`}>{entry}</li>)}</ol><p>On entry, the clock catches up one simulated hour per real hour away, up to seven days. The world does not run in the background.</p>
      </div>
    </div>}
  </section>;
}
