import { InvestigationPreview } from "../../../components/InvestigationPreview";
import { ambiguousObjective, canActOnProject } from "../../../components/project-status";
import { ProjectObjective } from "../../../components/ProjectObjective";
import { ProjectStepEvidence } from "../../../components/ProjectStepEvidence";
import { isMaxLayerFormat, maxLayerFormats, maxLayerIdeaLimit } from "../../../../../../icvs/max-layer";
import { DiscoveryResult } from "./DiscoveryResult";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { cancelProject, createGamesProject, createMaxLayerProject, createProject, getProject, handoffProjectToFactory, listProjects, retryProjectStep, reviewProject, startProject } from "../../../api/projects";
import { AsyncState } from "../../../components/AsyncState";
import { useApi } from "../../../hooks/useApi";
import { orderProjectSteps } from "./project-step-order";
import { useGovernor } from "../../../layouts/GovernorLayout";
import { isString, useTabDraft } from "../../../hooks/useTabDraft";
import { projectLifetimeMs, PublishWorkspaceProject } from "../../../routes/workspace-context";
import { projectStatus, projectStepStatus } from "../../../components/project-status";

export function ProjectPanel() {
  const { actorId, role } = useGovernor();
  const [params, setParams] = useSearchParams();
  const linkedId = params.get("project");
  const scope = `staff:${actorId}`;
  const [cursors,setCursors] = useState<(string|null)[]>([null]);
  const loadList = useCallback((signal:AbortSignal) => listProjects(cursors[cursors.length-1]!,signal,undefined,true),[cursors,actorId]);
  const list = useApi(loadList,10000);
  const owned = list.data?.items.filter(project => project.actor === actorId) ?? [];
  const [storedSelected,setSelected,selectedFailed] = useTabDraft(scope, "project-selected", "", isString);
  const selected = linkedId && /^[A-Za-z0-9_-]{1,120}$/.test(linkedId) ? linkedId : storedSelected;
  function selectProject(id: string) {
    setSelected(id);
    if (linkedId) setParams((current) => { const next = new URLSearchParams(current); next.delete("project"); return next; }, { replace: true });
  }
  const load = useCallback((signal:AbortSignal) => selected ? getProject(selected,signal) : Promise.resolve(null),[selected, actorId]);
  const detail = useApi(load,10000);
  const publishProject = useContext(PublishWorkspaceProject);
  useEffect(() => {
    if (!selected) return;
    const project = detail.data;
    if (detail.error || (project && (project.id !== selected || project.actor !== actorId))) {
      publishProject({ id: selected, state: "unavailable" });
    } else if (project?.name && detail.updatedAt) {
      publishProject({ id: selected, name: project.name, module: project.module, observedAt: detail.updatedAt });
      // Expire after three missed polls, including when a background tab suspends refresh.
      const timer = window.setTimeout(() => publishProject({ id: selected, state: "stale" }), Math.max(0, detail.updatedAt + projectLifetimeMs - Date.now()));
      return () => { window.clearTimeout(timer); publishProject(null); };
    }
    return () => publishProject(null);
  }, [actorId, publishProject, selected, detail.data, detail.error, detail.updatedAt]);
  const [name,setName,nameFailed] = useTabDraft(scope, "project-name", "", isString);
  const [draftModule,setModule,moduleFailed] = useTabDraft(scope, "project-module", "max-sport", isString);
  const [type,setType,typeFailed] = useTabDraft(scope, "project-type", "standard", isString);
  const [idea,setIdea,ideaFailed] = useTabDraft(scope, "project-discovery-idea", "", isString);
  const [format,setFormat,formatFailed] = useTabDraft(scope, "project-discovery-format", "auto", isMaxLayerFormat);
  const mediaLink = params.get("domain") === "max-media";
  const module = mediaLink ? "max-media" : draftModule;
  const investigation = type === "investigation";
  const discoveryMode = module === "max-media" && type === "discovery";
  const [reason,setReason,reasonFailed] = useTabDraft(scope, "project-reason", "", isString);
  const [factoryName,setFactoryName,factoryNameFailed] = useTabDraft(scope, "project-factory-name", "", isString);
  const [factoryBrief,setFactoryBrief,factoryBriefFailed] = useTabDraft(scope, "project-factory-brief", "", isString);
  const [busy,setBusy] = useState(false);
  const writeInFlight = useRef(false);
  const [expiredObservation, setExpiredObservation] = useState<number>();
  useEffect(() => {
    const observedAt = detail.updatedAt;
    if (observedAt === undefined) return;
    const timer = window.setTimeout(() => setExpiredObservation(observedAt),
      Math.max(0, observedAt + projectLifetimeMs - Date.now()));
    return () => window.clearTimeout(timer);
  }, [detail.updatedAt]);
  const projectActionsDisabled = busy || expiredObservation === detail.updatedAt ||
    !canActOnProject(role, actorId, selected, detail, Date.now());
  const [error,setError] = useState("");
  const isKey = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
  const [createKey,setCreateKey,createKeyFailed] = useTabDraft(scope, "project-create-key", crypto.randomUUID(), isKey);
  const [actionKey,setActionKey,actionKeyFailed] = useTabDraft(scope, "project-action-key", crypto.randomUUID(), isKey);
  const [handoffKey,setHandoffKey,handoffKeyFailed] = useTabDraft(scope, "project-handoff-key", crypto.randomUUID(), isKey);
  async function perform(action:()=>Promise<unknown>, requiresDetail = true) {
    if (role !== "Governor" || !actorId || writeInFlight.current) return;
    if (requiresDetail && !canActOnProject(role, actorId, selected, detail, Date.now())) return;
    writeInFlight.current = true;
    setBusy(true);setError("");setActionKey(actionKey);setHandoffKey(handoffKey);
    try { await action();setActionKey(crypto.randomUUID());list.reload();detail.reload(); }
    catch(cause) { setError(cause instanceof Error ? cause.message : "Project request failed"); }
    finally {writeInFlight.current = false; setBusy(false);}
  }
  const [preview, setPreview] = useState("");
  const proposal = JSON.stringify([actorId, module, name.trim(), createKey]);
  const needsClarification = investigation && ambiguousObjective(name);
  async function create(gamesPlan = false) {
    if (role !== "Governor" || busy || writeInFlight.current || (investigation && (role !== "Governor" || preview !== proposal || needsClarification))) return;
    if (!name.trim() || (discoveryMode && !idea.trim())) return;
    setCreateKey(createKey);
    await perform(async()=>{ const created=discoveryMode ? await createMaxLayerProject(name.trim(),idea.trim(),format,createKey) : gamesPlan ? await createGamesProject(name.trim(),createKey) : await createProject(name.trim(),module,createKey,investigation);selectProject(created.id);setFactoryName(created.name.slice(0,120));setFactoryBrief("");setHandoffKey(crypto.randomUUID());setCreateKey(crypto.randomUUID());setName("");if(discoveryMode) setIdea(""); }, false);
  }
  return <section id="projects" className="panel"><h2>Projects</h2>
    <p>Coordinate research, analysis, writing and review as separate ICV steps. Each result needs Governor review before dependent work starts.</p>
    <label>Domain <select value={module} onChange={(e)=>{setModule(e.target.value);setType("standard");setCreateKey(crypto.randomUUID());
      if (mediaLink) setParams((current) => { const next = new URLSearchParams(current); next.delete("domain"); return next; }, { replace: true });}}><option value="max-sport">MAX-SPORT</option><option value="max-games">MAX-GAMES</option><option value="max-media">MAX-MEDIA</option></select></label>{" "}
    <label>Project type <select value={type} onChange={(e)=>{setType(e.target.value);setCreateKey(crypto.randomUUID());}}>
      <option value="standard">Standard ICV project</option><option value="investigation">Bounded investigation</option>
      {module === "max-media" && <option value="discovery">MAX-LAYER Discovery</option>}
    </select></label>
    {investigation && <p>Research and analysis only. Start separately and review each result before proceeding.</p>}{" "}
    <label>{discoveryMode ? "Working title " : "Project objective "} <input maxLength={150} value={name} onChange={(e)=>{setName(e.target.value);setCreateKey(crypto.randomUUID());}} /></label>{" "}
    {discoveryMode && <div>
      <p>Stage 1 discovers and assesses the idea. Stage 2 researches and plans the work after Governor review.</p>
      <label>Raw idea <textarea rows={4} maxLength={maxLayerIdeaLimit} value={idea} onChange={(e)=>{setIdea(e.target.value);setCreateKey(crypto.randomUUID());}} /></label>{" "}
      <label>Preferred format <select value={format} onChange={(e)=>{if(isMaxLayerFormat(e.target.value)) {setFormat(e.target.value);setCreateKey(crypto.randomUUID());}}}>
        {maxLayerFormats.map((option) => <option key={option} value={option}>{option === "auto" ? "Let discovery recommend" : option}</option>)}
      </select></label>
    </div>}
    {investigation ? <>
      {needsClarification && <p>Specify what the investigation should establish.</p>}
      {preview === proposal && role === "Governor" ? <>
        <InvestigationPreview name={name.trim()} module={module} />
        <button disabled={busy} onClick={()=>void create()}>Confirm and queue investigation</button>
        <button disabled={busy} onClick={()=>setPreview("")}>Cancel proposal</button>
      </> : <button disabled={role !== "Governor" || busy || !name.trim() || needsClarification}
        onClick={()=>setPreview(proposal)}>Review investigation</button>}
    </> : <button disabled={role !== "Governor" || busy || !name.trim() || (discoveryMode && !idea.trim())} onClick={()=>void create()}>{discoveryMode ? "Queue MAX-LAYER Discovery" : "Create project"}</button>}
    {module === "max-games" && !investigation && <><button disabled={role !== "Governor" || busy || !name.trim()} onClick={()=>void create(true)}>Create game planning project</button><p>Draft intake, market evidence assessment, requirements, design, architecture, build and test plans, then review. Uses existing analysis, writing and review ICVs; it does not build a game.</p></>}
    <AsyncState {...list} retry={list.reload} />
    {list.data && (owned.length ? <ul>{owned.map((project)=><li key={project.id}><button onClick={()=>{selectProject(project.id);setReason("");setFactoryName(project.name.slice(0,120));setFactoryBrief("");setHandoffKey(crypto.randomUUID());setActionKey(crypto.randomUUID());}}>{project.name}</button> · {project.status}</li>)}</ul> : <p>No projects to display.</p>)}
    <button disabled={cursors.length===1} onClick={()=>setCursors((items)=>items.slice(0,-1))}>Previous projects</button>{" "}
    <button disabled={!list.data?.nextCursor} onClick={()=>{if(list.data?.nextCursor) setCursors((items)=>[...items,list.data!.nextCursor]);}}>Next projects</button>
    {selected && <><AsyncState {...detail} retry={detail.reload} />{detail.data && detail.data.id === selected && detail.data.actor === actorId && detail.data.status !== "cancelled" && <div>
      <h3>{detail.data.name} · {projectStatus(detail.data)}</h3>
      {role !== "Governor" ? <p>Only Governors can manage projects.</p> :
        !busy && !detail.error && projectActionsDisabled &&
          <p role="status">Refresh project details before taking action.{" "}
            <button disabled={detail.refreshing} onClick={detail.reload}>Refresh project</button>
          </p>}
      {!busy && !detail.error && !error && <ProjectObjective project={detail.data} selected={selected} actor={actorId} observedAt={detail.updatedAt} />}
      {detail.data.discovery && <><p>MAX-LAYER Discovery · {detail.data.discovery.format === "auto" ? "Format to be recommended" : detail.data.discovery.format}</p><p><strong>Raw idea:</strong> {detail.data.discovery.idea}</p></>}
      {detail.data.discovery && detail.data.steps.length < 5 && <p>Each next stage is created after the Governor approves the current result.</p>}
      {["queued","paused"].includes(detail.data.status) && <button disabled={projectActionsDisabled} onClick={()=>void perform(()=>startProject(selected,actionKey))}>{detail.data.status === "paused" ? "Resume project" : "Start project"}</button>}
      <ol>{orderProjectSteps(detail.data.steps, detail.data.dependencies).map((step)=><li key={step.id}><strong>{step.name}</strong> · {step.icvId} · {projectStepStatus(step).label}
        {step.failureCode && step.attempts > 0 && <> · Attempts: {step.attempts}</>}
        {projectStepStatus(step).guidance && <p>{projectStepStatus(step).guidance}</p>}
        <ProjectStepEvidence step={step} correlationId={detail.data?.correlationId} />
        {step.summary && <p>{step.summary}</p>}{step.payload && <details><summary>Result</summary>
          {detail.data?.discovery && step.stepKey === "discovery" && step.payload.discovery
            ? <DiscoveryResult result={step.payload.discovery as Record<string, unknown>} awaitingReview={step.status === "review"} />
            : <pre>{JSON.stringify(step.payload,null,2)}</pre>}
        </details>}
        {step.status === "review" && <button disabled={projectActionsDisabled || !reason.trim()} onClick={()=>void perform(async()=>{await reviewProject(selected,step.id,reason.trim(),actionKey);setReason("");})}>Approve reviewed step</button>}
        {step.status === "review" && <button disabled={projectActionsDisabled || !reason.trim()} onClick={()=>void perform(async()=>{await reviewProject(selected,step.id,reason.trim(),actionKey,"rejected");setReason("");})}>Reject step</button>}
        {detail.data?.status === "failed" && step.status === "failed" && !step.resultId && <button disabled={projectActionsDisabled || !reason.trim()} onClick={()=>void perform(async()=>{await retryProjectStep(selected,step.id,reason.trim(),actionKey);setReason("");})}>Retry step</button>}
      </li>)}</ol>
      {(["queued","running","paused","review","failed"].includes(detail.data.status) || detail.data.steps.some((step)=>step.status === "review")) && <label>Review, retry or cancellation note <input maxLength={500} value={reason} onChange={(e)=>{setReason(e.target.value);setActionKey(crypto.randomUUID());}} /></label>}
      {detail.data.status === "review" && <button disabled={projectActionsDisabled || !reason.trim()} onClick={()=>void perform(async()=>{await reviewProject(selected,null,reason.trim(),actionKey);setReason("");})}>Complete reviewed project</button>}
      {detail.data.status === "review" && <button disabled={projectActionsDisabled || !reason.trim()} onClick={()=>void perform(async()=>{await reviewProject(selected,null,reason.trim(),actionKey,"rejected");setReason("");})}>Reject project</button>}
      {["queued","running","paused","review"].includes(detail.data.status) && <button disabled={projectActionsDisabled || !reason.trim()} onClick={()=>void perform(async()=>{await cancelProject(selected,reason.trim(),actionKey);setReason("");selectProject("");setCursors([null]);})}>Cancel project</button>}
      {detail.data.module === "max-games" && detail.data.status === "completed" && (detail.data.factoryHandoff ?
        <p>Factory intake linked: <Link to={`/portal/products/${encodeURIComponent(detail.data.factoryHandoff.productId)}`}>Open product</Link></p> :
        <section aria-label="Factory handoff"><h4>Send reviewed project to Product Factory</h4>
          <p>Enter the approved product brief. Build, QA and publication still require their configured services and evidence.</p>
          <label>Product name <input maxLength={120} value={factoryName} onChange={(e)=>{setFactoryName(e.target.value);setHandoffKey(crypto.randomUUID());}} /></label>{" "}
          <label>Product brief <textarea maxLength={4000} value={factoryBrief} onChange={(e)=>{setFactoryBrief(e.target.value);setHandoffKey(crypto.randomUUID());}} /></label>{" "}
          <button disabled={projectActionsDisabled || factoryName.trim().length<2 || factoryBrief.trim().length<20} onClick={()=>void perform(async()=>{await handoffProjectToFactory(selected,factoryName.trim(),factoryBrief.trim(),handoffKey);})}>Send to Product Factory</button>
        </section>)}
      <details><summary>Project events</summary><ol>{detail.data.events.map((event)=><li key={event.id}>{event.createdAt} · {event.eventType} · {event.actor}</li>)}</ol></details>
    </div>}</>}
    {error && <p role="alert">{error}</p>}
    {(selectedFailed || nameFailed || moduleFailed || typeFailed || ideaFailed || formatFailed || reasonFailed || factoryNameFailed || factoryBriefFailed || createKeyFailed || actionKeyFailed || handoffKeyFailed) && <p role="alert">Draft recovery is unavailable. Check the project before retrying after a reload.</p>}
  </section>;
}
