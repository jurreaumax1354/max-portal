import { useCallback, useState } from "react";
import { completeResearch, getResearchRuntime, startResearchDemonstration } from "../../../api/workflows";
import { AsyncState } from "../../../components/AsyncState";
import { useApi } from "../../../hooks/useApi";
import type { Workflow } from "../../../../../../runtime/workflow-engine/types";
import { useGovernor } from "../../../layouts/GovernorLayout";
import { useTabDraft } from "../../../hooks/useTabDraft";

type ReviewDraft = { text: string; key: string };
const validDrafts = (value: unknown): value is Record<string, ReviewDraft> => !!value && typeof value === "object" && !Array.isArray(value) && Object.values(value).every(item => !!item && typeof item === "object" && typeof (item as ReviewDraft).text === "string" && typeof (item as ReviewDraft).key === "string");

export function ResearchRuntimePanel({ workflow, reloadWorkflow }: { workflow: Workflow; reloadWorkflow: () => void }) {
  const { actorId } = useGovernor();
  const load = useCallback((signal: AbortSignal) => getResearchRuntime(workflow.workflowId, signal), [workflow.workflowId]);
  const runtime = useApi(load, 10000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drafts, setDrafts, draftsFailed] = useTabDraft<Record<string, ReviewDraft>>(`staff:${actorId}`, "research-review-drafts", {}, validDrafts);
  const draft = drafts[workflow.workflowId] ?? { text: "", key: "" };
  const review = draft.text;
  const data = runtime.data;
  const active = data?.assignments.find((item) => ["assigned", "accepted", "running"].includes(item.status));
  const nextMode = data?.nextExecutionMode === undefined ? data?.executionMode : data.nextExecutionMode;
  const displayedMode = workflow.status === "queued" ? nextMode : data?.executionMode;
  async function start() {
    if (!data) return;
    setBusy(true); setError("");
    try {
      await startResearchDemonstration(workflow.workflowId);
      runtime.reload(); reloadWorkflow();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Runtime request failed"); runtime.reload(); reloadWorkflow(); }
    finally { setBusy(false); }
  }
  async function complete() {
    if (!review.trim()) return;
    setBusy(true); setError("");
    const requestKey = draft.key || crypto.randomUUID();
    setDrafts(current => ({ ...current, [workflow.workflowId]: { text: review, key: requestKey } }));
    try { await completeResearch(workflow.workflowId, requestKey, review.trim()); setDrafts(current => { const next = { ...current }; delete next[workflow.workflowId]; return next; }); runtime.reload(); reloadWorkflow(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Review failed"); }
    finally { setBusy(false); }
  }
  return <section className="panel"><h2>Research runtime</h2>
    {displayedMode === "demonstration" && <p>The executor produces a demonstration result. It does not research the request.</p>}
    {displayedMode === "research" && <p>Source-based output requires Governor review before completion.</p>}
    <AsyncState {...runtime} retry={runtime.reload} />
    {data && <>
      <p>Capability: {data.resolution?.capability ?? "Not resolved"} · ICV: {data.resolution?.icv_id ?? "Not assigned"}</p>
      {data.sourceSetup && <details><summary>Research source setup</summary>
        <p>Configuration only: source approval, availability, network safety and costs still need verification. A separate source service can be used instead of the embedded reader.</p>
        <ul>
          <li>Research source: {data.sourceSetup.sourceAvailable ? "configured" : "not configured"}</li>
          <li>Embedded reader: {data.sourceSetup.embeddedEnabled ? "enabled" : "disabled"}</li>
          <li>Browser binding: {data.sourceSetup.browserBinding ? "present" : "missing"}</li>
          <li>Page reader binding: {data.sourceSetup.readerBinding ? "present" : "missing"}</li>
          <li>Quota binding: {data.sourceSetup.quotaBinding ? "present" : "missing"}</li>
          <li>Daily reader limit: {data.sourceSetup.quotaConfigured ? "configured" : "zero or invalid"}</li>
          <li>Source catalog format: {data.sourceSetup.catalogValid ? "valid" : "missing or invalid"}</li>
        </ul>
      </details>}
      {data.startup && <p>Startup: {data.startup.status} · {data.startup.stage}{data.startup.failure_code ? ` · ${data.startup.failure_code}` : ""}</p>}
      {data.assignments.length === 0 ? <p>No assignment yet.</p> : data.assignments.map((item) => <p key={item.assignmentId}>Assignment {item.assignmentId} · {item.icvId} · {item.status}{item.retryCount !== undefined && ` · retries: ${item.retryCount}`}{item.failureReason?.startsWith("AUTH_004") && " · Governor review required: execution authority is no longer current"}{item.nextRetryAt ? ` · retry scheduled after ${item.nextRetryAt}` : ""}{item.failureReason ? ` · ${item.failureReason}` : ""}</p>)}
      {workflow.status === "queued" && (!data.executionEnabled || data.startBlocker === "runtime_disabled"
        ? <p>Research execution is not enabled in this environment.</p>
        : data.startBlocker === "source_unconfigured"
          ? <p>Research source is not configured. Review the source setup before starting.</p>
          : data.startBlocker === "invalid_mode"
            ? <p>Research execution mode is invalid. Review the runtime configuration.</p>
            : <button disabled={busy || active?.status === "running"} onClick={() => void start()}>{nextMode === "demonstration" ? "Run demonstration" : "Run research"}</button>)}
      {data.result && <div><h3>Result available</h3><p>{data.result.summary}</p><pre>{JSON.stringify(data.result.payload, null, 2)}</pre></div>}
      {workflow.status === "review" && data.result && <div><label>Review note <input maxLength={500} value={review} onChange={(event) => { const text = event.target.value; setDrafts(current => ({ ...current, [workflow.workflowId]: { text, key: crypto.randomUUID() } })); }} /></label>{" "}
        <button disabled={busy || !review.trim()} onClick={() => void complete()}>Complete reviewed workflow</button></div>}
      <h3>Runtime events</h3>
      {data.events.length === 0 ? <p>No runtime events recorded.</p> : <ol>{data.events.map((event) => <li key={event.id}>{event.created_at} · {event.event_type} · {event.severity} · {event.actor} · {event.correlation_id}</li>)}</ol>}
    </>}
    {error && <p role="alert">{error}</p>}
    {draftsFailed && <p role="alert">Draft recovery is unavailable. Check the workflow before retrying after a reload.</p>}
  </section>;
}
