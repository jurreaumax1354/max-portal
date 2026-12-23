import { useCallback, useState } from "react";
import { api } from "../../api/client";
import { useApi } from "../../hooks/useApi";

type Proposal = {
  id: string; state: string; operands: [number, number]; actionable: boolean; message: string | null;
};

/** Only mounted in an explicitly built, synthetic preview. */
export function LocalQualification({ conversationId }: { conversationId: string }) {
  const url = `/api/local-beemax-wp003/${encodeURIComponent(conversationId)}`;
  const load = useCallback((signal: AbortSignal) => api<Proposal[]>(url, { signal }), [url]);
  const { data, error, reload } = useApi(load, 750);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  async function decide(id: string, action: "confirm" | "reject" | "cancel") {
    setPending(true);
    setFailure("");
    try { await api(url, { method:"POST", body:JSON.stringify({ id, action }) }); }
    catch (cause) { setFailure(cause instanceof Error ? cause.message : "Decision unavailable."); }
    finally { setPending(false); reload(); }
  }
  return <section aria-label="Local execution proposals">
    <h3>Synthetic execution</h3>
    {error && <p role="alert">The local proposal service is unavailable.</p>}
    {!error && data && data.length === 0 && <p>Ask how many crates you have if you combine two groups.</p>}
    {!error && data?.map(plan => <div key={plan.id}>
      <p role="status">{plan.state.charAt(0).toUpperCase() + plan.state.slice(1)} · Count {plan.operands[0]} and {plan.operands[1]} crates.</p>
      {plan.message && <p aria-live="polite">{plan.message}</p>}
      {plan.actionable && <>
        <button type="button" disabled={pending} onClick={() => void decide(plan.id, "confirm")}>Confirm and count</button>{" "}
        <button type="button" disabled={pending} onClick={() => void decide(plan.id, "reject")}>Reject proposal</button>{" "}
        <button type="button" disabled={pending} onClick={() => void decide(plan.id, "cancel")}>Cancel proposal</button>
      </>}
    </div>)}
    {failure && <p role="alert">{failure}</p>}
  </section>;
}
