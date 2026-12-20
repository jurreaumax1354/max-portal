import { useEffect, useReducer } from "react";
import { getApprovals } from "../../api/approvals";
import { Link } from "react-router-dom";
import { runtimeList, scopedHistory, hostFailure, hostPreflight, type RunEvidence, provenanceSummary, runtimeSummary } from "../../api/runtime-readiness";
import { api, type ApiError } from "../../api/client";
import type { Graph } from "../../api/universe";
import type { SystemHealth } from "../../types";
import { useApi } from "../../hooks/useApi";
import { useGovernor } from "../../layouts/GovernorLayout";
import type { ModuleManifest } from "../../types/module";

async function readHostList<T>(path: string, signal: AbortSignal, validate: (value: unknown) => T) {
  let value: unknown;
  try {
    value = await api<unknown>(path, { signal });
  } catch (error) {
    const failure = error as ApiError;
    const message = hostFailure(failure?.status, failure?.code);
    if (message === "unconfigured" || message === "unavailable") return message;
    throw new Error(message);
  }
  return validate(value);
}
export const getIcvs = (signal: AbortSignal) => readHostList("/api/icvs", signal, runtimeList);
export const getProvenance = (signal: AbortSignal) => readHostList("/api/provenance", signal, scopedHistory);

const getTopology = (signal: AbortSignal) => api<Graph>("/api/topology", { signal });
const getRuntimeHealth = (signal: AbortSignal) => api<SystemHealth>("/api/runtime/health", { signal });
type IcvRow = { id: string; name: string; state: string };
type ProviderStatus = { id: string; name: string; status: string; reason: string; capabilities: string[] };
const getProviders = (signal: AbortSignal) => api<{ providers: ProviderStatus[] }>("/api/providers/health", { signal });
const getRegisteredIcvs = async (signal: AbortSignal): Promise<IcvRow[] | null> => {
  const registry = await api<{ items: {id: string; name: string; status: string}[] }>("/api/registry/icvs?limit=10", { signal });
  return registry.items.map(({id,name,status}) => ({id,name,state:status}));
};
const skipRegistry = async () => null;
const getModules = (signal: AbortSignal) => api<ModuleManifest[]>("/api/modules", { signal });
function statusTone(status: string): string {
  const value = status.trim().toUpperCase();
  if (["RUNNING", "CONNECTED", "HEALTHY", "OPERATIONAL"].includes(value)) return "is-healthy";
  if (["FAILED", "PANICKED", "BLOCKED", "DEGRADED", "ATTENTION"].includes(value)) return "is-attention";
  return "is-unknown";
}

function GovernorDecisions() {
  const pending = useApi(getApprovals, 30000);
  return <section className="bemax-operation-panel" aria-label="Governor decisions">
    <div className="bemax-operation-title"><h2>Governor decisions</h2><Link to="/approvals">Review requests</Link></div>
    {pending.loading ? <p>Checking requests…</p> : pending.error || !Array.isArray(pending.data) || pending.data.some(item => item?.status !== "pending" || !["Low", "Medium", "High"].includes(item.risk))
      ? <p>Approval queue unavailable. <button type="button" onClick={pending.reload}>Refresh requests</button></p>
      : <p>Pending requests: {pending.data.length} · High risk: {pending.data.filter(item => item.risk === "High").length}</p>}
    <p>Project reviews stay in Mission Control. This queue does not verify learning approval, independent evaluation or collective adoption.</p>
    <details><summary>Cognitive authority and supervision</summary>
      <dl>
        <dt>P4 · Evidence</dt><dd>Independent acceptance is unverified here. Check the cited sources before relying on an answer.</dd>
        <dt>P5 · Individual learning</dt><dd>Blocked here. Project consent, evaluation and learning authorization are separate decisions.</dd>
        <dt>P6 · Investigations</dt><dd><Link to="/portal/mission-control#projects">Supervise projects</Link>. Confirm the plan, authorize the start, then review each handoff.</dd>
        <dt>P7 · Collective development</dt><dd>Inactive here. Reviewing a result does not authorize sharing it across projects.</dd>
      </dl>
    </details>
    <p>To propose a two-step investigation, enter “Create MAX-SPORT investigation: Compare sources” in the conversation. Starting it requires a separate decision.</p>
  </section>;
}

export function BemaxOperations({ run }: { run?: RunEvidence }) {
  const { role, actorId } = useGovernor();
  const [, refreshVerdict] = useReducer((revision: number) => revision + 1, 0);
  const expiresAt = role === "Governor" ? run?.expiresAt : undefined;
  useEffect(() => {
    if (expiresAt === undefined || !Number.isFinite(expiresAt)) return;
    // A grant can expire between polls. Re-evaluate on return from a throttled tab too.
    let timer: number;
    const checkExpiry = () => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) refreshVerdict();
      else timer = window.setTimeout(checkExpiry, Math.min(remaining, 2_147_483_647));
    };
    checkExpiry();
    document.addEventListener("visibilitychange", refreshVerdict);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshVerdict);
    };
  }, [expiresAt]);
  const providerHealth = useApi(getProviders, 30000);
  const topology = useApi(getTopology, 15000);
  const health = useApi(getRuntimeHealth, 15000);
  const icvs = useApi(getIcvs, 15000);
  const registry = useApi(role === "Governor" && !icvs.error && typeof icvs.data === "string" ? getRegisteredIcvs : skipRegistry, 15000);
  const modules = useApi(getModules, 30000);
  const provenance = useApi(getProvenance, 15000);
  const reasoning = providerHealth.data?.providers.filter(provider => provider.capabilities.some(item => item === "reasoning" || item === "chat"));
  return <aside className="bemax-operations" aria-label="Evidence, ICVs and runtime">
    <section className="bemax-operation-panel">
      <div className="bemax-operation-title"><h2>Reasoning provider</h2><button type="button" onClick={providerHealth.reload}>Refresh status</button></div>
      <p>Configuration and recorded observations. Refreshing this list does not contact the provider.</p>
      {providerHealth.loading && <p role="status">Loading provider status…</p>}
      {providerHealth.error && <p role="alert">Provider status unavailable.</p>}
      {!providerHealth.error && reasoning && (reasoning.length ? <ul>{reasoning.map(provider => <li key={provider.id}>
        <div><strong>{provider.name}</strong><p>{provider.reason}</p></div>
        <span className={statusTone(provider.status)}>{provider.status}</span>
      </li>)}</ul> : <p>No reasoning provider is configured. Workspace links and supported commands are still available.</p>)}
    </section>
    {role === "Governor" && <GovernorDecisions key={actorId} />}
    <section className="bemax-operation-panel" aria-label="Host preflight">
      <h2>Host preflight</h2>
      <p role="status">{hostPreflight(icvs, provenance, actorId, role === "Governor" ? run : undefined)}</p>
      <p>Health and registration do not prove execution. Verification requires a durable checkpoint, independent replay and a matching witness receipt.</p>
    </section>
    <section className="bemax-operation-panel">
      <div className="bemax-operation-title"><h2>Runtime</h2><Link to="/runtime">Open runtime</Link></div>
      {health.loading && <p role="status">Loading runtime…</p>}
      {health.error && <div role="alert"><p>{health.data ? "Refresh failed; showing the last result." : "Runtime data unavailable."}</p><button type="button" onClick={health.reload}>Retry</button></div>}
      {health.data && <>
        <p>Sampled {new Date(health.data.sampledAt).toLocaleString()}</p>
        <ul>{health.data.services.map((service) => <li key={service.name}><strong>{service.name}</strong><span className={statusTone(service.status)}>{service.status}</span></li>)}</ul>
        <p>Runtime health describes stored process states and configured bindings.</p>
      </>}
    </section>
    <section className="bemax-operation-panel">
      <div className="bemax-operation-title"><h2>ICV runtime</h2></div>
      {!icvs.error && Array.isArray(icvs.data) && icvs.data.length > 0 && <p>Status read only: {runtimeSummary(icvs.data)}</p>}
      {icvs.loading && <p role="status">Loading ICVs…</p>}
      {icvs.error && <div role="alert"><p>UNAVAILABLE {icvs.error}</p><button type="button" onClick={icvs.reload}>Retry</button></div>}
      {!icvs.error && typeof icvs.data === "string" && <><p>Live ICV runtime status is unavailable.</p><p>{icvs.data === "unconfigured" ? "Host kernel adapter is not configured." : "Service returned 503. Configuration is unknown."}</p><button type="button" onClick={icvs.reload}>Refresh ICV runtime</button>
        {role === "Governor" && <>
          <Link to="/portal/mission-control">Open Mission Control</Link>
          {registry.loading && <p role="status">Loading registered ICVs…</p>}
          {registry.error && <p role="alert">Registry unavailable.</p>}
          {registry.data && (registry.data.length ? <><p>Registration status only. These records do not report live execution.</p><ul>{registry.data.map(icv => <li key={icv.id}><strong>{icv.name}</strong><span className={statusTone(icv.state)}>{icv.state}</span></li>)}</ul></> : <p>No registered ICVs reported.</p>)}
        </>}
      </>}
      {!icvs.error && Array.isArray(icvs.data) && (icvs.data.length ? <ul>{icvs.data.map((icv) => <li key={icv.id}><strong>{icv.name}</strong><span className={statusTone(icv.state)}>{icv.state}</span></li>)}</ul> : <p>No ICVs reported.</p>)}
    </section>
    <section className="bemax-operation-panel">
      <div className="bemax-operation-title"><h2>Modules</h2><Link to="/beemax/modules">Open catalog</Link></div>
      {modules.loading && <p role="status">Loading modules…</p>}
      {modules.error && <div role="alert"><p>{modules.data ? "Refresh failed; showing the last result." : "UNAVAILABLE"}</p><button type="button" onClick={modules.reload}>Retry</button></div>}
      {modules.data && <><p>Declared catalog; status is not runtime discovery.</p><ul>{modules.data.map((module) => <li key={module.id}><details><summary>{module.name} · {module.id === "MAX-SIM" ? "Simulation" : module.domain ? "Domain" : "Software module"}</summary>
        <p>{module.description} · {module.category} · {module.domain || module.owners.join(", ") || "Owner unspecified"}</p>
        <p>Capabilities: {module.capabilities?.join(", ") || "Not listed"} · Dependencies: {module.dependencies.join(", ") || "None listed"}</p>
        {module.usedBy.length > 0 && <p>Used by {module.usedBy.join(", ")}</p>}
        {module.id === "MAX-SIM" && <Link to="/portal/max-sim">Inspect scenarios</Link>}</details><span>{module.availability === "READ_ONLY" ? "Declared read-only" : "Planned"}</span></li>)}</ul></>}
    </section>
    <section className="bemax-operation-panel">
      <div className="bemax-operation-title"><h2>Provenance</h2></div>
      {!provenance.error && Array.isArray(provenance.data) && <p>History read only: {provenanceSummary(provenance.data)}</p>}
      {provenance.loading && <p role="status">Loading provenance…</p>}
      {provenance.error && <div role="alert"><p>UNAVAILABLE {provenance.error}</p><button type="button" onClick={provenance.reload}>Retry</button></div>}
      {!provenance.error && typeof provenance.data === "string" && <><p>Live provenance is unavailable.</p><p>{provenance.data === "unconfigured" ? "Host event recorder adapter is not configured." : "Service returned 503. Configuration is unknown."}</p><button type="button" onClick={provenance.reload}>Refresh provenance</button></>}
      {!provenance.error && Array.isArray(provenance.data) && (provenance.data.length ? <ul>{provenance.data.slice(-5).reverse().map((event) => <li key={event.id}><strong>{event.type}</strong><span>{event.entityId}</span></li>)}</ul> : <p>No provenance events recorded.</p>)}
    </section>
    <section className="bemax-operation-panel">
      <div className="bemax-operation-title"><h2>Universe map</h2><Link to="/portal/twin">Open map</Link></div>
      {topology.loading && <p role="status">Loading topology…</p>}
      {topology.error && <div role="alert"><p>{topology.data ? "Refresh failed; showing the last result." : "Topology unavailable."}</p><button type="button" onClick={topology.reload}>Retry</button></div>}
      {topology.data && <>
        <p>{topology.data.nodes.length} nodes · {topology.data.edges.length} relationships · sampled {new Date(topology.data.sampledAt).toLocaleString()}</p>
        {topology.data.nodes.length ? <ul>{topology.data.nodes.slice(0, 6).map((node) => <li key={node.id}><strong>{node.label}</strong><span className={statusTone(node.status || "")}>{node.kind} · {node.status || "Unknown"}</span></li>)}</ul> : <p>No topology records reported.</p>}
      </>}
    </section>
  </aside>;
}
