import { LocalQualification } from "./LocalQualification";
import { ProjectObjective } from "../ProjectObjective";
import { ProjectStepEvidence } from "../ProjectStepEvidence";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { cancelProject, getProject, listProjects, retryProjectStep, reviewProject, startProject } from "../../api/projects";
import { useApi } from "../../hooks/useApi";
import { isString, useTabDraft } from "../../hooks/useTabDraft";
import { DiscoveryResult } from "../../pages/mission-control/components/DiscoveryResult";
import { orderProjectSteps } from "../../pages/mission-control/components/project-step-order";
import { AsyncState } from "../AsyncState";
import { projectStatus, projectStepStatus } from "../project-status";

type SavedAction = { signature: string; key: string };
const noAction = { signature: "", key: "" };
function isSavedAction(value: unknown): value is SavedAction {
  return !!value && typeof value === "object" && "signature" in value && typeof value.signature === "string" &&
    "key" in value && typeof value.key === "string" && (value.key === "" || /^[0-9a-f-]{36}$/i.test(value.key));
}

function BemaxProjectRun({ id, actorId }: { id: string; actorId: string }) {
  const load = useCallback((signal: AbortSignal) => getProject(id, signal), [id]);
  const detail = useApi(load, 5000);
  const scope = `staff:${actorId}:bemax-project:${id}`;
  const [note, setNote, noteFailed] = useTabDraft(scope, "note", "", isString);
  const [saved, setSaved, keyFailed] = useTabDraft(scope, "action", noAction, isSavedAction);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  async function perform(action: string, operation: (key: string) => Promise<unknown>) {
    if (inFlight.current || detail.error) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    const signature = JSON.stringify([action, action === "start" ? "" : note.trim()]);
    const key = saved.signature === signature && saved.key ? saved.key : crypto.randomUUID();
    setSaved({ signature, key });
    try {
      await operation(key);
      setSaved(noAction);
      if (action !== "start") setNote("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Project request failed.");
    } finally {
      detail.reload();
      inFlight.current = false;
      setBusy(false);
    }
  }

  const project = detail.data;
  if (!project) return <AsyncState {...detail} retry={detail.reload} />;
  if (project.actor !== actorId || project.id !== id) return <p role="alert">Project unavailable.</p>;
  const disabled = busy || detail.refreshing || Boolean(detail.error);
  const reviewDisabled = disabled || !note.trim();
  const cancelable = ["queued", "running", "paused", "review"].includes(project.status);
  return <div className="bemax-project-run">
    <p role="status"><strong>{project.name}</strong> · {projectStatus(project)}</p>
    <AsyncState {...detail} retry={detail.reload} />
    {!busy && !detail.error && !error && <ProjectObjective project={project} selected={id} actor={actorId} observedAt={detail.updatedAt} />}
    {project.discovery && <p><strong>Raw idea:</strong> {project.discovery.idea}</p>}
    {project.status === "completed" && <p>The development package is approved. Publishing is a separate release.</p>}
    {["queued", "paused"].includes(project.status) && <button type="button" disabled={disabled}
      onClick={() => void perform("start", key => startProject(id, key))}>{project.status === "paused" ? "Resume project" : "Start discovery"}</button>}
    {(cancelable || project.status === "failed") && <label>
      Review, retry or cancellation note <textarea rows={2} maxLength={500} value={note} disabled={busy} onChange={event => setNote(event.target.value)} />
    </label>}
    {project.discovery && project.steps.length < 5 && <p>Each next stage is created after the Governor approves the current result.</p>}
    <ol>{orderProjectSteps(project.steps, project.dependencies).map(step => <li key={step.id}>
      <strong>{step.name}</strong>{step.icvId && <> · {step.icvId}</>} · {projectStepStatus(step).label}
      {step.failureCode && step.attempts > 0 && <> · Attempts: {step.attempts}</>}
      {projectStepStatus(step).guidance && <p>{projectStepStatus(step).guidance}</p>}
      <ProjectStepEvidence step={step} correlationId={project.correlationId} />
      {step.summary && <p>{step.summary}</p>}
      {step.payload && <details open={step.status === "review" ? true : undefined}><summary>Result</summary>
        {step.stepKey === "discovery" && step.payload.discovery
          ? <DiscoveryResult result={step.payload.discovery as Record<string, unknown>} awaitingReview={project.status === "running" && step.status === "review"} />
          : <pre>{JSON.stringify(step.payload, null, 2)}</pre>}
      </details>}
      {project.status === "running" && step.status === "review" && <>
        <button type="button" disabled={reviewDisabled} onClick={() => void perform(`approve:${step.id}`, key => reviewProject(id, step.id, note.trim(), key))}>Approve reviewed step</button>{" "}
        <button type="button" disabled={reviewDisabled} onClick={() => void perform(`reject:${step.id}`, key => reviewProject(id, step.id, note.trim(), key, "rejected"))}>Reject step</button>
      </>}
      {project.status === "failed" && step.status === "failed" && !step.resultId && <button type="button" disabled={reviewDisabled}
        onClick={() => void perform(`retry:${step.id}`, key => retryProjectStep(id, step.id, note.trim(), key))}>Retry step</button>}
    </li>)}</ol>
    {project.status === "review" && <>
      <button type="button" disabled={reviewDisabled} onClick={() => void perform("approve-project", key => reviewProject(id, null, note.trim(), key))}>Approve development package</button>{" "}
      <button type="button" disabled={reviewDisabled} onClick={() => void perform("reject-project", key => reviewProject(id, null, note.trim(), key, "rejected"))}>Reject project</button>{" "}
    </>}
    {cancelable && <button type="button" disabled={reviewDisabled} onClick={() => void perform("cancel", key => cancelProject(id, note.trim(), key))}>Cancel project</button>}
    {busy && <p role="status">Saving project action…</p>}
    {error && <p role="alert">{error}</p>}
    {(noteFailed || keyFailed) && <p role="alert">Draft recovery is unavailable. Check project status before retrying after a reload.</p>}
    <p><Link to={`/portal/mission-control?project=${encodeURIComponent(id)}#projects`}>Open project in Mission Control</Link></p>
  </div>;
}

/** One authenticated conversation's durable discovery projects and their current Governor controls. */
export function BemaxProjectTracker({ conversationId, actorId, newProjectId }: { conversationId: string; actorId: string; newProjectId: string }) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [selected, setSelected] = useState(newProjectId);
  const cursor = cursors.at(-1) ?? null;
  const load = useCallback((signal: AbortSignal) => listProjects(cursor, signal, conversationId), [cursor, conversationId, newProjectId, actorId]);
  const list = useApi(load);
  useEffect(() => {
    if (newProjectId) { setSelected(newProjectId); setCursors([null]); }
  }, [newProjectId]);
  const items = list.data?.items.filter(project => project.actor === actorId) ?? [];
  const id = selected || items[0]?.id;
  return <section className="bemax-projects" aria-label="MAX-MEDIA projects in this conversation">
    {import.meta.env.VITE_BEEMAX_WP003 === "true" && <LocalQualification key={conversationId} conversationId={conversationId} />}
    <h3>MAX-MEDIA projects</h3>
    <AsyncState {...list} retry={list.reload} />
    {list.data && !id && <p>No discovery projects in this conversation.</p>}
    {id && <>
      <label>Project in this conversation <select value={id} onChange={event => setSelected(event.target.value)}>
        {!items.some(project => project.id === id) && <option value={id}>Current project</option>}
        {items.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
      </select></label>
      <BemaxProjectRun key={id} id={id} actorId={actorId} />
    </>}
    {cursors.length > 1 && <button type="button" onClick={() => { setSelected(""); setCursors(items => items.slice(0, -1)); }}>Previous projects</button>}{" "}
    {list.data?.nextCursor && <button type="button" onClick={() => { setSelected(""); setCursors(items => [...items, list.data!.nextCursor]); }}>Next projects</button>}
  </section>;
}
