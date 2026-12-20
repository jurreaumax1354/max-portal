import { foundationIntent } from "../../../../../portal-os/foundation-plan";
import { OperationsObjectives, useOperations } from "./OperationsObjectives";
import { interpretObjective } from "../../../../../portal-os/operations-objective";
import {CurrentReading,virtualQuestion} from "../../pages/virtual/capabilities";
import { OfficeAnswer } from "./Office";
import { officeIntent, type OfficeIntent } from "../../bemax/routing/office";
import { isMaxLayerFormat, maxLayerFormats, maxLayerIdeaLimit, type MaxLayerFormat } from "../../../../../icvs/max-layer";
import { useContext, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { askEvidence, chatBemax, createConversation, getConversationMessages, listConversations, searchMemory, type BemaxConversation, type BemaxConversationMessage, type BemaxMemory, type WebSource } from "../../api/bemax";
import { parseSportsCommand, type SportsCommand } from "../../../../../services/sports-orchestrator/commands";
import { sportsResponse } from "../../bemax/routing/sports-response";
import { previewBemaxCommand, executeBemaxCommand, type BemaxCommandPreview } from "../../api/bemax-commands";
import { parseIntent } from "../../bemax/routing/intent-parser";
import { PortalRegistry } from "../../bemax/routing/registry";
import { routePortalIntent } from "../../bemax/routing/portal-router";
import { ambiguousObjective } from "../project-status";
import { InvestigationPreview } from "../InvestigationPreview";
import { projectCommand, type ProjectCommand } from "../../bemax/routing/project-command";
import { createMaxLayerProject, createProject } from "../../api/projects";
import { researchExecutionCommand, researchWorkflowCommand } from "../../bemax/routing/research-command";
import { simulationCommand } from "../../bemax/routing/simulation-command";
import { createResearchWorkflow, ensureResearchIcv } from "../../api/workflows";
import { isRetryableApiError, type ApiError } from "../../api/client";
import { SportsGameForm } from "./SportsGameForm";
import { useGovernor } from "../../layouts/GovernorLayout";
import { BemaxMemoryPanel } from "./BemaxMemoryPanel";
import { BemaxPromptInput } from "./BemaxPromptInput";
import { BemaxResponsePanel, BemaxWebSources } from "./BemaxResponsePanel";
import { BemaxLinkedText } from "./BemaxLinkedText";
import { BemaxProjectTracker } from "./BemaxProjectTracker";
import { BemaxToolPanel, type BemaxToolStatus } from "./BemaxToolPanel";
import { ScenarioLab } from "../max-sim/ScenarioLab";
import "../max-sim/max-sim.css";
import { isBoolean, isString, useTabDraft } from "../../hooks/useTabDraft";

import { Icon } from "../Icon";
import { portableContext, workspaceMessage, type WorkspaceContext } from "../../routes/workspace-context";

interface ChatMessage { role: "user" | "assistant"; content: string; webSources?: WebSource[]; }
function restoreMessages(history: BemaxConversationMessage[]): ChatMessage[] {
  return history.flatMap((message): ChatMessage[] => {
    if (message.role !== "user" && message.role !== "assistant") return [];
    const stored = message.metadata?.webSources;
    const webSources = message.role === "assistant" && Array.isArray(stored) ? stored.filter((source) => {
      if (!source || typeof source.id !== "string" || typeof source.title !== "string" || typeof source.snippet !== "string" || typeof source.url !== "string") return false;
      try { const url = new URL(source.url); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; }
    }) : undefined;
    return [{ role: message.role, content: message.content, webSources }];
  });
}

export function BemaxHud({ portalContext }: { portalContext?: WorkspaceContext }) {
  const navigate = useNavigate();
  const virtual = useContext(CurrentReading);
  const { role, actorId } = useGovernor();
  const operations = useOperations(actorId, role === "Governor");
  const [lastConversation, setLastConversation] = useTabDraft(`staff:${actorId}`, "bemax-conversation", "", isString);
  const [sportsForm, setSportsForm] = useTabDraft(`staff:${actorId}`, "bemax-sports-form-open", false, isBoolean);
  const [simulationOpen, setSimulationOpen] = useState(false);
  const scrollBody = useRef<HTMLDivElement>(null);
  const toolStart = useRef<HTMLDivElement>(null);
  const [conversationId, setConversationId] = useState("");
  const [conversations, setConversations] = useState<BemaxConversation[]>([]);
  const [conversationBusy, setConversationBusy] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [office, setOffice] = useState<{kind: OfficeIntent; selected?: string; key:string}>();
  const [response, setResponse] = useState("");
  const [confidence, setConfidence] = useState<number>();
  const [loading, setLoading] = useState(false);
  const [includeWorkspace, setIncludeWorkspace] = useState(false);
  const context = portableContext(portalContext, includeWorkspace);
  const workspace = context.label;
  const [webSearch, setWebSearch] = useState(false);
  const [webSources, setWebSources] = useState<WebSource[]>();
  const [error, setError] = useState("");
  const [memories, setMemories] = useState<BemaxMemory[]>([]);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [memoryError, setMemoryError] = useState("");
  const [activeTools, setActiveTools] = useState<BemaxToolStatus>("idle");
  const [lastPrompt, setLastPrompt] = useState("");
  const [pendingSports, setPendingSports] = useState<{ preview: BemaxCommandPreview; tool: SportsCommand["toolId"] } | null>(null);
  const [pendingProject, setPendingProject] = useState<(ProjectCommand & { requestedBy: string }) | null>(null);
  const [projectFormat, setProjectFormat] = useState<MaxLayerFormat>("auto");
  const [createdProjectId, setCreatedProjectId] = useState("");
  const [mediaProjectId, setMediaProjectId] = useState("");
  const projectRequestId = useRef("");
  const [pendingResearch, setPendingResearch] = useState<string | null>(null);
  const [createdWorkflowId, setCreatedWorkflowId] = useState("");
  const [actionError, setActionError] = useState(false);
  const initialization = useRef<Promise<{ conversation: BemaxConversation | undefined; conversations: BemaxConversation[]; history: BemaxConversationMessage[] }> | null>(null);
  const conversationInFlight = useRef(false);
  const pendingChat = useRef<{ conversationId: string; message: string; webSearch: boolean; key: string } | null>(null);
  const workflowInFlight = useRef(false);
  const workflowRequestId = useRef("");
  const directResearchRequest = useRef<{ name: string; key: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    initialization.current ??= (async () => {
      const conversations = await listConversations();
      const conversation = conversations.find(item => item.id === lastConversation) ?? conversations[0] ?? (role !== "Read Only" ? await createConversation() : undefined);
      const history = conversation ? await getConversationMessages(conversation.id) : [];
      return { conversation, conversations: conversations.length || !conversation ? conversations : [conversation], history };
    })();
    initialization.current.then(({ conversation, conversations, history }) => {
      if (!cancelled) {
        setConversationId(conversation?.id ?? "");
        if (conversation) setLastConversation(conversation.id);
        setConversations(conversations);
        setMessages((previous) => previous.length ? previous : restoreMessages(history));
      }
    }).catch((cause: unknown) => {
      if (!cancelled) { setError(cause instanceof Error ? cause.message : "Unable to open BEEMAX conversations."); setActionError(true); setHistoryError("Conversation history is unavailable."); }
    }).finally(() => { if (!cancelled) setConversationBusy(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (office) scrollBody.current?.scrollIntoView({block:"nearest"});
  }, [office]);

  const refreshConversations = useCallback(async () => {
    try { setConversations(await listConversations()); setHistoryError(""); }
    catch { setHistoryError("Conversation history is unavailable."); }
  }, []);

  const switchConversation = useCallback(async (id?: string) => {
    if ((!id && role === "Read Only") || conversationInFlight.current || loading || conversationBusy || (id && id === conversationId)) return;
    conversationInFlight.current = true; setConversationBusy(true); setError("");
    try {
      const nextId = id ?? (await createConversation()).id;
      pendingChat.current = null;
      const history = id ? await getConversationMessages(nextId) : [];
      setOffice(undefined);
      setConversationId(nextId);
      setMediaProjectId("");
      setLastConversation(nextId);
      setMessages(restoreMessages(history));
      setResponse(""); setConfidence(undefined); setWebSources(undefined); setMemories([]); setMemoryError("");
      setPendingResearch(null); setPendingProject(null); setPendingSports(null); setCreatedProjectId(""); setCreatedWorkflowId(""); setActionError(false); setLastPrompt(""); setActiveTools("idle");
      await refreshConversations();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to open the conversation."); setActionError(true);
    } finally { conversationInFlight.current = false; setConversationBusy(false); }
  }, [conversationId, conversationBusy, loading, refreshConversations, role, setLastConversation]);

  const handlePrompt = useCallback(async (prompt: string) => {
    scrollBody.current?.scrollTo(0, 0);
    setError(""); setResponse(""); setConfidence(undefined); setWebSources(undefined); setLastPrompt(prompt);
    setPendingResearch(null); setPendingProject(null); setPendingSports(null); setCreatedProjectId(""); setCreatedWorkflowId(""); setActionError(false);
    setOffice(undefined);
    const answer = virtualQuestion(prompt,role,virtual?.current);
    if(answer){
      setMemories([]); setMemoryError(""); setActiveTools("idle");
      setResponse(answer.message);
      setMessages(previous=>[...previous,{role:"user",content:prompt},{role:"assistant",content:answer.message}]);
      if(answer.path) navigate(answer.path);
      return;
    }
    const kind = officeIntent(prompt);
    if (kind) {
      setMemories([]); setMemoryError(""); setActiveTools("idle");
      const content = kind === "restricted" ? "Class C · Restricted in this workspace. No action taken."
        : kind === "approval" ? "Approval language is not authorization. Review the exact request in Governor decisions. Nothing approved."
        : role !== "Governor" ? "Governor permission required for office records."
        : kind === "stop" ? "No stop sent. Check the exact project, then request cancellation in Mission Control. Cancellation does not prove a running executor stopped."
        : kind === "continue" ? "Review the current step before resuming in Mission Control. Nothing restarted."
        : kind === "investigate" ? "MAX-SPORTS · Proposed investigation only. Dispatch blocked by unverified domain authority."
        : "Class A · Read-only inspection. Records appear below when available.";
      if (role === "Governor" && kind !== "restricted" && kind !== "approval") {
        const selected = context.freshness === "current" ? context.object?.id : undefined;
        setOffice({kind, selected: selected || createdProjectId, key:crypto.randomUUID()});
      }
      setResponse(content);
      setMessages(previous => [...previous, {role:"user",content:prompt}, {role:"assistant",content}]);
      return;
    }
    // Evidence questions never enter command routing, web search or provider history.
    if (/^evidence\s*[:[]/i.test(prompt.trim())) {
      setMemories([]); setMemoryError("");
      const match = /^evidence(?:\[(project|game):([^\]]+)\])?:\s*(.+)$/is.exec(prompt.trim());
      if (!match || !match[3]?.trim()) { setError("Use Evidence: question or Evidence[project:ID]: question."); return; }
      if (!conversationId || role === "Read Only") { setError("An active conversation with write access is required."); return; }
      const scope = match[1]?.toLowerCase();
      const id = match[2]?.trim();
      setLoading(true); setActiveTools("running");
      try {
        const result = await askEvidence(conversationId, match[3], scope === "project" ? { projectId: id } : scope ? { gameId: id } : {});
        const trace = [result.evidence, result.excluded].flatMap((rows, i) => rows.map(row =>
          [
            `${i ? "Excluded" : "Matched"} ${row.id} (${row.status}): ${row.reason}`,
            row.messageId && `message ${row.messageId}`, row.icvId && `ICV ${row.icvId}`,
            row.assignmentId && `assignment ${row.assignmentId}`, row.workflowId && `workflow ${row.workflowId}`,
            row.stepId && `step ${row.stepId}`, row.reviewId && `review ${row.reviewId}`,
            row.observedAt && `observed ${row.observedAt}`, row.expiresAt && `expires ${row.expiresAt}`,
            row.reportedConfidence === "low" && "Source confidence: low",
          ].filter(Boolean).join(" · ")));
        const content = [scope ? `${scope}: ${id}` : "Personal memory", result.response, ...trace].join("\n");
        setResponse(content); setMessages(previous => [...previous, { role: "user", content: prompt }, { role: "assistant", content }]);
        setActiveTools("completed");
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Evidence unavailable."); setActiveTools("failed"); }
      finally { setLoading(false); }
      return;
    }
    const sports = parseSportsCommand(prompt);
    if (sports) {
      setMemories([]); setMemoryError("");
      if (role !== "Governor") { setError("Governor permission required for BEEMAX sports commands."); setActionError(true); return; }
      setMessages(previous => [...previous, { role: "user", content: prompt }]);
      setLoading(true); setActiveTools("running");
      try {
        const result: unknown = await previewBemaxCommand(prompt);
        if (result && typeof result === "object" && "proposalId" in result) {
          setPendingSports({ preview: result as BemaxCommandPreview, tool: sports.toolId });
          setActiveTools("idle");
        } else {
          const message = sportsResponse(sports.toolId, result);
          setResponse(message); setMessages(previous => [...previous, { role: "assistant", content: message }]); setActiveTools("completed");
        }
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Sports command failed."); setActionError(true); setActiveTools("failed"); }
      finally { setLoading(false); }
      return;
    }
    if (/\b(?:team twin|player twin|sportsbook|market lines)\b/i.test(prompt)) {
      setResponse("That sports capability is planned for a later phase and is not available yet.");
      return;
    }
    if (simulationCommand(prompt)) {
      setMemories([]); setMemoryError(""); setActiveTools("idle"); setSimulationOpen(true);
      setMessages((previous) => [...previous, { role: "user", content: prompt }, { role: "assistant", content: "MAX-SIM is ready. Choose your assumptions and run a local comparison." }]);
      return;
    }
    const project = projectCommand(prompt);
    if (project) {
      setMemories([]); setMemoryError("");
      if (role !== "Governor") { setError("Governor permission required to create a project."); setActionError(true); return; }
      if (project.discoveryIdea && project.discoveryIdea.length > maxLayerIdeaLimit) { setError("Raw ideas must be 2,000 characters or fewer."); setActionError(true); return; }
      if (project.investigation && ambiguousObjective(project.name)) { setError("Specify what the investigation should establish."); setActionError(true); return; }
      if (project.name.length > 150) { setError("Project objectives must be 150 characters or fewer."); setActionError(true); return; }
      setMessages((previous) => [...previous, { role:"user", content:prompt }]);
      projectRequestId.current = crypto.randomUUID(); setProjectFormat("auto"); setPendingProject({ ...project, requestedBy: actorId }); setActiveTools("idle"); return;
    }
    const research = researchWorkflowCommand(prompt);
    if (research !== null) {
      setMemories([]); setMemoryError("");
      if (role !== "Governor") { setError("Governor permission required to create a workflow."); setActionError(true); return; }
      if (research.length > 160) { setError("Workflow requests must be 160 characters or fewer."); setActionError(true); return; }
      setMessages((previous) => [...previous, { role: "user", content: prompt }]);
      workflowRequestId.current = crypto.randomUUID();
      setPendingResearch(research);
      setActiveTools("idle");
      return;
    }
    const directResearch = researchExecutionCommand(prompt);
    if (directResearch !== null) {
      setMemories([]); setMemoryError("");
      if (role !== "Governor") { setError("Governor permission required to run a workflow."); setActionError(true); return; }
      if (directResearch.length > 160) { setError("Workflow requests must be 160 characters or fewer."); setActionError(true); return; }
      if (workflowInFlight.current) return;
      if (directResearchRequest.current?.name !== directResearch) directResearchRequest.current = { name: directResearch, key: crypto.randomUUID() };
      workflowInFlight.current = true; setLoading(true); setActiveTools("running");
      setMessages((previous) => [...previous, { role: "user", content: prompt }]);
      let workflowId = "";
      try {
        await ensureResearchIcv();
        const workflow = await createResearchWorkflow(directResearch, directResearchRequest.current.key, true);
        workflowId = workflow.workflowId; setCreatedWorkflowId(workflowId);
        const mode = workflow.executionMode;
        directResearchRequest.current = null;
        const message = mode === "demonstration"
          ? `Started a research workflow demonstration for “${workflow.name}”. The demonstration does not perform research; view its status in Mission Control.`
          : mode === "research"
            ? `Started source-based research for “${workflow.name}”. Review its status and evidence in Mission Control.`
            : `Started a research workflow for “${workflow.name}”. View its execution mode and status in Mission Control.`;
        setResponse(message); setMessages((previous) => [...previous, { role: "assistant", content: message }]); setActiveTools("completed");
      } catch (cause) {
        const reason = cause instanceof Error ? cause.message : "Unable to start research execution.";
        setError(workflowId ? `Workflow created. ${reason} View it in Mission Control.` : `${reason} Check Mission Control before retrying; the creation outcome may be unknown.`);
        setActionError(true); setActiveTools("failed");
      } finally { workflowInFlight.current = false; setLoading(false); }
      return;
    }
    const objective = foundationIntent(prompt) ?? interpretObjective(prompt);
    if (objective) {
      setMemories([]); setMemoryError(""); setActiveTools("idle"); setLoading(true);
      try {
        const reply = await operations.accept(objective);
        setResponse(reply);
        setMessages(previous => [...previous, {role: "user", content: prompt}, {role: "assistant", content: reply}]);
      } finally { setLoading(false); }
      return;
    }
    const intent = parseIntent(prompt);
    setSimulationOpen(false);
    if (intent.type === "tool" && intent.target === "max-sports") {
      if (role === "Governor") setSportsForm(true);
      else setError("Governor permission required to create a sports game.");
      return;
    }
    if (intent.type === "navigate" || intent.type === "simulate") {
      const target = intent.type === "simulate" ? "max-sim" : intent.target;
      if (!target) {
        setError("BEEMAX could not determine a valid Portal destination.");
        return;
      }
      setMessages((previous) => [...previous, { role: "user", content: prompt }, { role: "assistant", content: `Opening ${target === "max-sim" ? "MAX-SIM scenarios" : target}.` }]);
      routePortalIntent(target, navigate);
      return;
    }
    if (role === "Read Only") { setError("Write access required for BEEMAX chat. You can still open workspaces."); setActionError(true); return; }
    if (!conversationId) { setError("BEEMAX is still creating your secure conversation. Please try again in a moment."); return; }

    const message = workspaceMessage(prompt, context);
    if (message.length > 20_000) {
      setError("Shorten your question or turn off workspace context to send it.");
      setActionError(true);
      return;
    }
    const previousChat = pendingChat.current;
    const retry = previousChat?.conversationId === conversationId && previousChat.message === message && previousChat.webSearch === webSearch;
    const turnKey = retry ? previousChat.key : crypto.randomUUID();
    pendingChat.current = { conversationId, message, webSearch, key: turnKey };
    setLoading(true); setMemoryLoading(true); setMemoryError(""); setActiveTools("running");
    if (!retry) setMessages((previous) => [...previous, { role: "user", content: prompt }]);
    const memoryRequest = searchMemory(prompt).then((items) => { setMemories(items); }).catch((cause: unknown) => {
      setMemoryError(cause instanceof Error ? cause.message : "Memory retrieval failed.");
    }).finally(() => setMemoryLoading(false));
    try {
      const result = await chatBemax(conversationId, message, webSearch, turnKey);
      pendingChat.current = null;
      setResponse(result.response || "No response was returned.");
      setConfidence(result.confidence);
      setWebSources(result.webSources);
      setActiveTools("completed");
      setMessages((previous) => [...previous, { role: "assistant", content: result.response || "No response was returned.", webSources: result.webSources }]);
      void refreshConversations();
      await memoryRequest;
    } catch (cause) {
      if (!isRetryableApiError(cause)) pendingChat.current = null;
      setError(cause instanceof Error ? cause.message : "BEEMAX could not complete the request.");
      setActiveTools("failed");
    } finally { setLoading(false); }
  }, [actorId, conversationId, createdProjectId, virtual, context, navigate, role, webSearch, refreshConversations, operations]);

  const confirmSports = useCallback(async () => {
    if (!pendingSports || workflowInFlight.current || role !== "Governor") return;
    workflowInFlight.current = true; setLoading(true); setError(""); setActiveTools("running");
    try {
      const result = await executeBemaxCommand(pendingSports.preview.proposalId);
      const message = sportsResponse(pendingSports.tool, result.result?.body);
      setPendingSports(null); setResponse(message); setMessages(previous => [...previous, { role: "assistant", content: message }]); setActiveTools("completed");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Sports command failed. Check the sports studio before retrying."); setActionError(true); setActiveTools("failed"); }
    finally { workflowInFlight.current = false; setLoading(false); }
  }, [pendingSports, role]);

  const confirmProject = useCallback(async () => {
    if (!pendingProject || pendingProject.requestedBy !== actorId || workflowInFlight.current || role !== "Governor") return;
    workflowInFlight.current = true; setLoading(true); setActiveTools("running"); setError("");
    try {
      const project = pendingProject.discoveryIdea
        ? await createMaxLayerProject(pendingProject.name,pendingProject.discoveryIdea,projectFormat,projectRequestId.current,conversationId)
        : await createProject(pendingProject.name,pendingProject.module,projectRequestId.current,pendingProject.investigation);
      setPendingProject(null);
      if (pendingProject.discoveryIdea) setMediaProjectId(project.id);
      else setCreatedProjectId(project.id);
      const message = pendingProject.discoveryIdea
        ? `Queued “${project.name}”. Start discovery under MAX-MEDIA projects in this conversation. ICV research waits for Governor approval.`
        : pendingProject.investigation
          ? `Queued investigation “${project.name}”. Execution has not started. Use Mission Control to start research and review its evidence before analysis.`
          : `Queued project “${project.name}” with research, analysis, writing and review steps. Execution has not started.`;
      setResponse(message); setMessages((previous) => [...previous,{role:"assistant",content:message}]); setActiveTools("completed");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create project."); setActionError(true); setActiveTools("failed");
    } finally { workflowInFlight.current = false; setLoading(false); }
  }, [actorId,conversationId,pendingProject,projectFormat,role]);

  const confirmResearch = useCallback(async () => {
    if (!pendingResearch || workflowInFlight.current || role !== "Governor") return;
    workflowInFlight.current = true;
    const name = pendingResearch;
    setLoading(true); setActiveTools("running"); setError("");
    try {
      const workflow = await createResearchWorkflow(name, workflowRequestId.current);
      setPendingResearch(null);
      const message = `Queued research workflow “${workflow.name}”. No ICV is assigned and execution has not started.`;
      setResponse(message); setCreatedWorkflowId(workflow.workflowId); setActiveTools("completed");
      setMessages((previous) => [...previous, { role: "assistant", content: message }]);
    } catch (cause) {
      const status = cause instanceof Error ? (cause as ApiError).status : undefined;
      const reason = cause instanceof Error ? cause.message : "Unable to create workflow.";
      setError(status === undefined || status >= 500 ? `${reason} You can retry this request using the same key.` : reason);
      setActionError(true); setActiveTools("failed");
    } finally { workflowInFlight.current = false; setLoading(false); }
  }, [pendingResearch, role]);

  useEffect(() => {
    const body = scrollBody.current;
    const target = toolStart.current;
    if (simulationOpen && body && target) {
      const scrollRegion = body.scrollHeight > body.clientHeight ? body : body.closest<HTMLElement>(".portal-companion .bemax-hud");
      if (scrollRegion) scrollRegion.scrollTop += target.getBoundingClientRect().top - scrollRegion.getBoundingClientRect().top;
    }
  }, [simulationOpen]);

  const retryLast = useCallback(() => { if (lastPrompt && !loading) void handlePrompt(lastPrompt); }, [handlePrompt, lastPrompt, loading]);

  return (
    <section className="bemax-hud" aria-label="BEEMAX command surface">
      <header className="bemax-hud__heading"><div className="bemax-hud__identity"><span className="bemax-hud__mark" aria-hidden="true"><Icon name="spark" size={22} /></span><div><span className="bemax-hud__eyebrow">INTELLIGENCE COMPANION</span><h2>BEEMAX</h2></div></div>
        <span className={`bemax-hud__connection ${conversationId ? "is-ready" : ""}`} aria-live="polite">{conversationId ? "Conversation ready" : conversationBusy ? "Loading conversations" : historyError ? "Conversation unavailable" : "No saved conversation"}</span>
      </header>
      {portalContext && <div className="bemax-context">
        <p>Workspace: <strong>{workspace ?? "Portal-OS1"}</strong></p>
        <p>Project: <strong>{portalContext.project?.name ?? portalContext.domain ?? "None selected"}</strong></p>
        <details>
          <summary>Context details</summary>
          <dl>
            <dt>Context</dt><dd>{context.freshness} · {context.source === "portal-os1:project-panel" ? "Project panel" : "Portal navigation"}</dd>
            <dt>Chat context</dt><dd>{context.sharing === "workspace-label" ? "Workspace name only"
              : includeWorkspace ? "Not shared while workspace context is unavailable" : "Not shared"}</dd>
            <dt>Staff role</dt><dd>{portalContext.role}</dd>
            {portalContext.workspace && <><dt>Route pattern</dt><dd>{portalContext.workspace.route}</dd></>}
            {portalContext.project ? <><dt>Project ID</dt><dd>{portalContext.project.id}</dd></>
              : portalContext.reference && <><dt>{portalContext.reference.kind} reference from URL</dt><dd>{portalContext.reference.id}</dd></>}
          </dl>
          <p>BE-MAX can open workspaces. {role === "Read Only" ? "Chat is read only." : "Chat and web search rely on configured services."} {role === "Governor" && "Governed commands use existing permission checks."}</p>
        </details>
        {(workspace || includeWorkspace) && role !== "Read Only" && <label><input type="checkbox" checked={includeWorkspace}
          disabled={!includeWorkspace && (loading || context.freshness !== "current")}
          onChange={(event) => setIncludeWorkspace(event.target.checked)} /> Include workspace name in chat</label>}
      </div>}
      <div className="bemax-conversations">
        {role !== "Read Only" && <button type="button" onClick={() => void switchConversation()} disabled={loading || conversationBusy}>New conversation</button>}
        <details><summary>Recent conversations</summary>
          <p>Up to 50 recent conversations; each shows the latest 100 saved messages. AI chat and linked MAX-MEDIA projects stay with the conversation.</p>
          {historyError && <p role="alert">{historyError} <button type="button" onClick={() => void refreshConversations()}>Retry history</button></p>}
          {!conversationBusy && !historyError && conversations.length === 0 && <p>No earlier conversations found.</p>}
          <ul>{conversations.map((conversation) => <li key={conversation.id}>
            <button type="button" disabled={loading || conversationBusy || conversation.id === conversationId} aria-current={conversation.id === conversationId ? "true" : undefined} onClick={() => void switchConversation(conversation.id)}>
              {conversation.title} · {new Date(conversation.updatedAt).toLocaleString()}{conversation.id === conversationId ? " (current)" : ""}
            </button></li>)}</ul>
        </details>
      </div>
      <BemaxPromptInput key={conversationId} conversationId={conversationId} onSubmit={handlePrompt} loading={loading || conversationBusy} />
      {role !== "Read Only" && <label className="bemax-web-option"><input type="checkbox" checked={webSearch} disabled={loading} onChange={(event) => setWebSearch(event.target.checked)} /> Search the web for answers (sends your question to the search service)</label>}
      <div className="bemax-hud__body" ref={scrollBody}>
      <BemaxResponsePanel response={response} confidence={confidence} evidence={memories} webSources={webSources} loading={loading} error={error} onRetry={actionError || !lastPrompt ? undefined : retryLast} />
      {role === "Governor" && !office && <div className="office-asks">{["What are the ICVs doing?", "What is blocked?", "Investigate MAX-SPORTS commercial readiness"].map(question =>
        <button type="button" key={question} disabled={loading || conversationBusy} onClick={() => void handlePrompt(question)}>{question}</button>)}</div>}
      <OperationsObjectives ops={operations} />
      {office && <OfficeAnswer key={office.key} kind={office.kind} selected={office.selected} conversation={conversationId} />}
      {role === "Governor" && <p className="bemax-media-shortcut"><Link to={PortalRegistry["max-media"].path}>Open MAX-MEDIA</Link>{" · "}To queue a discovery, type <code>Create MAX-MEDIA discovery: your idea</code>.</p>}
      {pendingSports && <section className="panel" aria-label="Confirm sports command"><h3>Confirm sports command</h3><p className="bemax-action-state">Proposed · awaiting Governor confirmation</p>
        <p>{pendingSports.preview.preview}</p><p>{(() => { try { const game = JSON.parse(pendingSports.preview.snapshot) as { away?: string; home?: string; gameDate?: string }; return `${game.away} at ${game.home} · ${game.gameDate}`; } catch { return "Game details unavailable"; } })()}</p>
        {pendingSports.preview.input.runs && <p>{Number(pendingSports.preview.input.runs).toLocaleString()} simulations</p>}
        <button type="button" disabled={loading} onClick={() => void confirmSports()}>Confirm and run</button>{" "}<button type="button" disabled={loading} onClick={() => setPendingSports(null)}>Cancel</button></section>}
      {role === "Governor" && pendingProject && pendingProject.requestedBy === actorId && <section className="panel" aria-label="Confirm project"><h3>Confirm project</h3><p className="bemax-action-state">Proposed · awaiting Governor confirmation</p>
        <p>{pendingProject.name} · {pendingProject.module}</p>
        {pendingProject.discoveryIdea
          ? <><p>{pendingProject.discoveryIdea}</p><p>MAX-LAYER will assess the idea and recommend a format. Research waits for Governor approval of its discovery package.</p>
            <label>Preferred format <select disabled={loading} value={projectFormat} onChange={(e)=>{
              if (isMaxLayerFormat(e.target.value)) { setProjectFormat(e.target.value); projectRequestId.current = crypto.randomUUID(); }
            }}>{maxLayerFormats.map((option) => <option key={option} value={option}>{option === "auto" ? "Let discovery recommend" : option}</option>)}</select></label></>
          : pendingProject.investigation
            ? <InvestigationPreview name={pendingProject.name} module={pendingProject.module} />
            : <p>Research, analysis, writing and review steps will be queued for supervision.</p>}
        <button type="button" disabled={loading} onClick={() => void confirmProject()}>Create project</button>{" "}
        <button type="button" disabled={loading} onClick={() => setPendingProject(null)}>Cancel</button></section>}
      {createdProjectId && <p><Link to={`/portal/mission-control?project=${encodeURIComponent(createdProjectId)}#projects`}>View projects in Mission Control</Link></p>}
      {role === "Governor" && conversationId && !conversationBusy && <BemaxProjectTracker key={conversationId}
        conversationId={conversationId} actorId={actorId} newProjectId={mediaProjectId} />}
      {pendingResearch && <section className="panel" aria-label="Confirm research workflow"><h3>Confirm research workflow</h3><p className="bemax-action-state">Proposed · awaiting Governor confirmation</p>
        <p>{pendingResearch}</p><p>The workflow will be queued for supervision.</p>
        <button type="button" disabled={loading} onClick={() => void confirmResearch()}>Create workflow</button>{" "}
        <button type="button" disabled={loading} onClick={() => setPendingResearch(null)}>Cancel</button></section>}
      {createdWorkflowId && <p><Link to={`/mission-control/history/${encodeURIComponent(createdWorkflowId)}`}>View workflow in Mission Control</Link></p>}
      {sportsForm && role === "Governor" && <SportsGameForm onClose={() => setSportsForm(false)} />}
      <div className="bemax-hud__messages" role="log" aria-live="polite" aria-relevant="additions">
        {messages.length === 0 && <p className="bemax-hud__empty">Ask BEEMAX to open a Portal workspace or answer a question.</p>}
        {messages.map((message, index) => <article className={`bemax-hud__message is-${message.role}`} key={`${index}-${message.role}`}><span>{message.role === "user" ? "YOU" : "BEEMAX"}</span><p><BemaxLinkedText text={message.content} sources={message.webSources} /></p>{message.webSources && <details><summary>Sources for this answer</summary><BemaxWebSources sources={message.webSources} /></details>}</article>)}
      </div>
      <p><button type="button" onClick={() => setSimulationOpen((open) => !open)} aria-expanded={simulationOpen} aria-controls={simulationOpen ? "bemax-simulation" : undefined}>{simulationOpen ? "Close MAX-SIM comparison" : "Try a MAX-SIM comparison"}</button></p>
      {simulationOpen && <div id="bemax-simulation" ref={toolStart}><ScenarioLab /><p><Link to="/portal/max-sim">Open MAX-SIM workspace</Link></p></div>}
      <div className="bemax-hud__support-panels"><BemaxMemoryPanel memories={memories} loading={memoryLoading} error={memoryError} /><BemaxToolPanel onStatus={setActiveTools} /></div>
      <p className="bemax-hud__tool-status" aria-live="polite">Request status: {activeTools === "completed" ? "response received" : activeTools}</p>
      <footer className="bemax-hud__footer">Ask a question, or try “Show me my model accuracy”.</footer>
      </div>
    </section>
  );
}

