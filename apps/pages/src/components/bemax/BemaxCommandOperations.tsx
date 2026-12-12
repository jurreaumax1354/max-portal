import { useState } from "react";
import { executeBemaxCommand, previewBemaxCommand, type BemaxCommandPreview } from "../../api/bemax-commands";
import { useGovernor } from "../../layouts/GovernorLayout";

export function BemaxCommandOperations() {
  const { role } = useGovernor();
  const [command, setCommand] = useState("");
  const [preview, setPreview] = useState<BemaxCommandPreview | null>(null);
  const [result, setResult] = useState<unknown>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (role !== "Governor") return null;
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setPreview(null); setResult(null);
    try {
      const value = await previewBemaxCommand(command);
      if (value && typeof value === "object" && "proposalId" in value) setPreview(value as BemaxCommandPreview);
      else setResult(value);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Command request failed"); }
    finally { setBusy(false); }
  }
  async function confirm() {
    if (!preview) return;
    setBusy(true); setError("");
    try { setResult(await executeBemaxCommand(preview.proposalId)); setPreview(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Command execution failed"); }
    finally { setBusy(false); }
  }
  return <section className="panel bemax-command-operations" aria-labelledby="bemax-ops-title">
    <h2 id="bemax-ops-title">Governor command operations</h2>
    <p>Reads run directly. Write commands show a five-minute preview and require your confirmation.</p>
    <details><summary>Supported command examples</summary><p>Show dashboard · List workflows · List ICVs · List approvals · Show workflow ID · Show ICV ID · Create project: NAME · Create research workflow: NAME · Queue/cancel workflow ID · Requeue workflow ID because REASON · Activate/suspend/archive ICV ID · Approve/reject approval ID · Override approval ID because REASON</p></details>
    <form onSubmit={submit}><label htmlFor="bemax-governor-command">Command</label><input id="bemax-governor-command" value={command} onChange={(event) => setCommand(event.target.value)} maxLength={1000} required placeholder="List workflows" /><button disabled={busy}>{busy ? "Working…" : "Run command"}</button></form>
    {preview && <div role="group" aria-label="Confirm command"><h3>Review before execution</h3><p className="bemax-action-state">Proposed · awaiting Governor confirmation</p><p>{preview.toolId}</p><p>{preview.preview}</p><pre>{JSON.stringify(preview.input, null, 2)}</pre><p>Expires {new Date(preview.expiresAt).toLocaleString()}</p><button disabled={busy} onClick={() => void confirm()}>Confirm and execute</button><button disabled={busy} onClick={() => setPreview(null)}>Cancel</button></div>}
    {error && <p role="alert">{error}</p>}{result !== null && <div><p>Command response received. Check the returned state for the outcome.</p><pre aria-live="polite">{JSON.stringify(result, null, 2)}</pre></div>}
  </section>;
}
