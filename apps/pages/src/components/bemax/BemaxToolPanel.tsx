import { useState } from "react";
import { Link } from "react-router-dom";
import { executeTool } from "../../api/bemax";
import { useGovernor } from "../../layouts/GovernorLayout";
import { isString, useTabDraft } from "../../hooks/useTabDraft";

export type BemaxToolStatus = "idle" | "running" | "completed" | "failed";
function recordedScenario(output: unknown, gameId: string): string {
  const invalid = new Error("Could not verify the MAX-SIM record for this game. Reload to check again.");
  if (!output || typeof output !== "object" || !("run" in output) || !("rootNode" in output)) throw invalid;
  const { run, rootNode } = output;
  if (run === null && rootNode === null) return `No completed run recorded for ${gameId}.`;
  if (!run || typeof run !== "object" || !("gameId" in run) || run.gameId !== gameId ||
      !("id" in run) || typeof run.id !== "string" || !run.id.trim() ||
      !("createdAt" in run) || typeof run.createdAt !== "string" || !run.createdAt.trim()) throw invalid;
  const source = `Game ${gameId} · Run ${run.id} · Recorded ${run.createdAt}`;
  if (rootNode === null) return `${source} · No scenario nodes to display.`;
  if (!rootNode || typeof rootNode !== "object" || !("condition" in rootNode) ||
      typeof rootNode.condition !== "string" || !rootNode.condition.trim()) throw invalid;
  return `${source} · Root scenario: ${rootNode.condition}`;
}

export function BemaxToolPanel({ onStatus }: { onStatus?: (status: BemaxToolStatus) => void }) {
  const { actorId, role } = useGovernor();
  const [gameId, setGameId, gameIdFailed] = useTabDraft(`staff:${actorId}`, "bemax-tool-game-id", "", isString);
  const [status, setStatus] = useState<BemaxToolStatus>("idle");
  const [message, setMessage] = useState("");
  async function runMaxSim(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const requested = gameId.trim();
    if (!requested || status === "running") return;
    setStatus("running"); onStatus?.("running"); setMessage("");
    try {
      const result = await executeTool("max-sim.latest", { gameId: requested });
      if (!result.success) throw new Error("MAX-SIM records are unavailable. Try again later.");
      setMessage(recordedScenario(result.output, requested));
      setStatus("completed"); onStatus?.("completed");
    } catch (cause) {
      setStatus("failed"); onStatus?.("failed");
      setMessage(cause instanceof Error ? cause.message : "MAX-SIM lookup failed.");
    }
  }
  return <section className="bemax-side-panel" aria-label="BEEMAX tools"><h3>Tools</h3>
    <ul className="bemax-tool-list">{role !== "Read Only" && <li><strong>MAX-SIM</strong><span className={`bemax-tool-status is-${status}`}>{status === "completed" ? "response received" : status}</span>
      <p>Read the latest stored run. This does not start a simulation.</p>
      <form onSubmit={runMaxSim}><label htmlFor="bemax-game-id">Game ID</label><input id="bemax-game-id" value={gameId} maxLength={120} disabled={status === "running"} onChange={(event) => { setGameId(event.target.value); setMessage(""); setStatus("idle"); }} placeholder="Recorded game ID" /><button disabled={status === "running" || !gameId.trim()}>{status === "running" ? "Loading…" : "Load latest"}</button></form>
      {message && <p role={status === "failed" ? "alert" : "status"}>{message}</p>}</li>}
      <li><strong>Portfolio Tool</strong><Link to="/portal/portfolio">Open portfolio</Link></li><li><strong>Analytics Tool</strong><Link to="/portal/analytics">Open analytics</Link></li><li><strong>Marketplace Tool</strong><Link to="/portal/marketplace">Open Marketplace operations</Link></li>
    </ul>{gameIdFailed && <p role="alert">Draft recovery is unavailable in this browser.</p>}</section>;
}
