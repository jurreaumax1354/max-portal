import { LocalCheckpoint } from "./LocalCheckpoint";
import { useCallback, useState } from "react";
import { api } from "../../api/client";
import { useApi } from "../../hooks/useApi";

type Proposal = {
  recovery?: {resultId:string; request:string; text:string; eventId:string};
  recipient:string; writer:boolean; area: boolean; handoff: string | null; evidence: unknown;
  id: string; state: string; operands: [number, number]; actionable: boolean; message: string | null;
};

/** Only mounted in an explicitly built, synthetic preview. */
export function LocalQualification({ conversationId }: { conversationId: string }) {
  const url = `/api/local-beemax-wp003/${encodeURIComponent(conversationId)}`;
  const load = useCallback((signal: AbortSignal) => api<Proposal[]>(url, { signal }), [url]);
  const { data, error, reload } = useApi(load, 750);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  async function decide(id: string, action: "confirm" | "reject" | "cancel" | "handoff" | "recover", resultId?:string) {
    setPending(true);
    setFailure("");
    try { await api(url, { method:"POST", body:JSON.stringify({ id, action,resultId }) }); }
    catch (cause) { setFailure(cause instanceof Error ? cause.message : "Decision unavailable."); }
    finally { setPending(false); reload(); }
  }
  return <section aria-label="Local execution proposals">
    <h3>Synthetic execution</h3>
    <LocalCheckpoint />
    {error && <p role="alert">The local proposal service is unavailable.</p>}
    {!error && data && data.length === 0 && <p>Ask about two groups of crates, or try “What is the area of a 3 by 5 metre rectangle?”</p>}
    {!error && data?.map(plan => <div key={plan.id}>
      <p role="status">{plan.state.charAt(0).toUpperCase() + plan.state.slice(1)} · {plan.area ? `Calculate and check the area of a ${plan.operands[0]} by ${plan.operands[1]} metre rectangle.${plan.writer?" Draft a report after approval.":""}` : `Count ${plan.operands[0]} and ${plan.operands[1]} crates.`}</p>
      {plan.message && <p aria-live="polite">{plan.message}</p>}
      {plan.evidence != null && <details><summary>Inspect execution evidence</summary>
        <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(plan.evidence,null,2)}</pre>
      </details>}
      {plan.recovery && <div style={{overflowWrap:"anywhere"}}>
        <p>{plan.recovery.request} — retained draft: {plan.recovery.text}</p>
        <p>Result {plan.recovery.resultId} · Event {plan.recovery.eventId}</p>
        <button type="button" disabled={pending} onClick={()=>void decide(plan.id,"recover",plan.recovery!.resultId)}>
          Approve delivery without rerunning
        </button>
      </div>}
      {plan.actionable && <>
        {plan.handoff ?
        <button type="button" disabled={pending} onClick={() => void decide(plan.id, "handoff",plan.handoff!)}>Approve handoff to {plan.recipient}</button> :
        <button type="button" disabled={pending} onClick={() => void decide(plan.id, "confirm")}>{plan.area?"Confirm calculation":"Confirm and count"}</button>}{" "}
        <button type="button" disabled={pending} onClick={() => void decide(plan.id, "reject")}>Reject proposal</button>{" "}
        <button type="button" disabled={pending} onClick={() => void decide(plan.id, "cancel")}>Cancel proposal</button>
      </>}
    </div>)}
    {failure && <p role="alert">{failure}</p>}
  </section>;
}
