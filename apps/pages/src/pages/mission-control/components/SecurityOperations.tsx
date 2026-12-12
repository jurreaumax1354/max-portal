import { useCallback, useMemo, useState } from "react";
import { API_URL, api } from "../../../api/client";
import { AsyncState } from "../../../components/AsyncState";
import { useApi } from "../../../hooks/useApi";
import { useGovernor } from "../../../layouts/GovernorLayout";
import { isString, useTabDraft } from "../../../hooks/useTabDraft";

export interface SecurityAlert { id: string; category: string; severity: string; status: string; count: number; eventCount: number; threshold: number; lastSeen: string; assignedTo: string | null }
export function SecurityAlertOperations({ alerts, reload }: { alerts: SecurityAlert[]; reload: () => void }) {
  const { actorId } = useGovernor();
  const [notes, setNotes, notesFailed] = useTabDraft(`staff:${actorId}`, "security-alert-notes", "", isString);
  const [assignee, setAssignee, assigneeFailed] = useTabDraft(`staff:${actorId}`, "security-alert-assignee", "governor", isString);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function action(id: string, operation: string) {
    setError(""); setBusy(true);
    try {
      const body = operation === "resolve" ? { resolutionNotes: notes } : operation === "assign" ? { assignedTo: assignee, notes } : { notes };
      await api(`/api/security/alerts/${encodeURIComponent(id)}/${operation}`, { method: "POST", body: JSON.stringify(body) });
      setNotes(""); reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Alert update failed"); }
    finally { setBusy(false); }
  }
  return <section className="panel"><h2>Security alerts</h2><p>Thresholds monitor recorded API permission denials and failed staff sign-ins.</p>
    <label>Notes <input value={notes} maxLength={5000} onChange={(event) => setNotes(event.target.value)} /></label>{" "}
    <label>Assign to staff ID <input value={assignee} maxLength={120} onChange={(event) => setAssignee(event.target.value)} /></label>
    {error && <p role="alert">{error}</p>}
    {(notesFailed || assigneeFailed) && <p role="alert">Draft recovery is unavailable in this browser.</p>}
    {alerts.length ? alerts.map((alert) => <div key={alert.id}><p>{alert.lastSeen} · {alert.severity} · {alert.category} · {alert.status} · {alert.eventCount} events, {alert.count} occurrences · assigned: {alert.assignedTo ?? "none"}</p>
      {alert.status === "open" && <button disabled={busy || notes.length > 1000} onClick={() => void action(alert.id, "acknowledge")}>Acknowledge</button>}{" "}
      {(alert.status === "acknowledged" || alert.status === "investigating") && <button disabled={busy || !assignee.trim() || notes.length > 1000} onClick={() => void action(alert.id, "assign")}>Assign</button>}{" "}
      {alert.status === "acknowledged" && <button disabled={busy || notes.length > 1000} onClick={() => void action(alert.id, "investigate")}>Investigate</button>}{" "}
      {alert.status === "investigating" && <button disabled={busy || !notes.trim()} onClick={() => void action(alert.id, "resolve")}>Resolve with notes</button>}{" "}
      {alert.status === "resolved" && <button disabled={busy || notes.length > 1000} onClick={() => void action(alert.id, "archive")}>Archive</button>}
    </div>) : <p>No alerts recorded.</p>}
  </section>;
}
interface AuditEvent { id: string; type: string; actor: string | null; role: string | null; resource: string | null; createdAt: string }
interface AuditPage { items: AuditEvent[]; nextCursor: string | null; hasMore: boolean }
export function SecurityAuditPanel() {
  const { token } = useGovernor();
  const [type, setType] = useState(""); const [actor, setActor] = useState(""); const [role, setRole] = useState("");
  const [start, setStart] = useState(""); const [end, setEnd] = useState(""); const [cursor, setCursor] = useState("");
  const [error, setError] = useState("");
  const filters = useMemo(() => {
    const params = new URLSearchParams();
    if (type) params.set("eventType", type); if (actor.trim()) params.set("actor", actor.trim()); if (role) params.set("role", role);
    if (start) params.set("startDate", `${start}T00:00:00.000Z`); if (end) params.set("endDate", `${end}T23:59:59.999Z`);
    return params.toString();
  }, [type, actor, role, start, end]);
  const load = useCallback((signal: AbortSignal) => api<AuditPage>(`/api/security/audit?${filters}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { signal }), [filters, cursor]);
  const audit = useApi(load);
  async function download(format: "csv" | "json") {
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/security/export?${filters}&format=${format}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) { const body = await response.json().catch(() => ({})) as { error?: string }; throw new Error(body.error ?? "Export failed"); }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a"); link.href = url; link.download = `security-audit.${format}`; link.click(); URL.revokeObjectURL(url);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Export failed"); }
  }
  return <section className="panel"><h2>Audit center</h2><p>Restricted to Governor. Exports contain up to 1,000 matching events.</p>
    <label>Event type <select value={type} onChange={(event) => { setType(event.target.value); setCursor(""); }}><option value="">All</option><option value="auth_failure">Authentication failure</option><option value="permission_denied">Permission denied</option><option value="alert_update">Alert update</option></select></label>{" "}
    <label>Actor <input value={actor} maxLength={120} onChange={(event) => { setActor(event.target.value); setCursor(""); }} /></label>{" "}
    <label>Role <input value={role} maxLength={120} onChange={(event) => { setRole(event.target.value); setCursor(""); }} /></label>{" "}
    <label>From <input type="date" value={start} onChange={(event) => { setStart(event.target.value); setCursor(""); }} /></label>{" "}
    <label>To <input type="date" value={end} onChange={(event) => { setEnd(event.target.value); setCursor(""); }} /></label>
    <p><button onClick={() => void download("csv")}>Export CSV</button>{" "}<button onClick={() => void download("json")}>Export JSON</button></p>
    {error && <p role="alert">{error}</p>}<AsyncState {...audit} retry={audit.reload} />
    {audit.data && <>{audit.data.items.length ? audit.data.items.map((event) => <p key={event.id}>{event.createdAt} · {event.type} · {event.actor ?? "anonymous"} · {event.resource ?? "—"}</p>) : <p>No matching events.</p>}
      <button disabled={!cursor} onClick={() => setCursor("")}>First page</button>{" "}<button disabled={!audit.data.hasMore || !audit.data.nextCursor} onClick={() => setCursor(audit.data!.nextCursor!)}>Next page</button></>}
  </section>;
}

interface Escalation { id: string; alertId: string; severity: string; policyId: string; createdAt: string }
const loadEscalations = (signal: AbortSignal) => api<{ items: Escalation[] }>("/api/security/escalations", { signal });
export function SecurityEscalations() {
  const state = useApi(loadEscalations, 30000);
  return <section className="panel"><h2>Governor escalation queue</h2><p>Automatic escalation is inactive until SLA policies are configured.</p>
    <AsyncState {...state} retry={state.reload} />
    {state.data && (state.data.items.length ? state.data.items.map((item) => <p key={item.id}>{item.createdAt} · {item.severity} · {item.policyId} · alert {item.alertId}</p>) : <p>No escalations recorded.</p>)}
  </section>;
}

type SessionRow = {id:string;createdAt:number;expiresAt:number;status:"active"|"revoked"|"expired"};
export function MyStaffSessions() {
  const [cursor,setCursor] = useState("");
  const [busy,setBusy] = useState(false), [error,setError] = useState("");
  const load = useCallback((signal:AbortSignal) => api<{items:SessionRow[];next:string|null}>(
    "/api/security/internal/my-sessions"+(cursor ? "?before="+encodeURIComponent(cursor) : ""),{signal}),[cursor]);
  const sessions = useApi(load,15000);
  async function revoke(id:string) {
    setBusy(true); setError("");
    try { await api("/api/auth/revoke",{method:"POST",headers:{"Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({sessionId:id})}); sessions.reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to revoke session"); }
    finally { setBusy(false); }
  }
  return <section className="panel"><h2>My staff sessions</h2><p>Status at the last successful refresh. Revoking this browser’s session also ends its protected access.</p>
    <AsyncState {...sessions} retry={sessions.reload} />{error && <p role="alert">{error}</p>}
    {sessions.data && (sessions.data.items.length ? <ul>{sessions.data.items.map(row=><li key={row.id}>
      {new Date(row.createdAt).toLocaleString()} · {row.id.slice(-8)} · {row.status}{" "}
      {row.status==="active" && <button disabled={busy || !!sessions.error} onClick={()=>void revoke(row.id)}>Revoke session {row.id.slice(-8)}</button>}
    </li>)}</ul> : <p>No sessions on this page.</p>)}
    {sessions.data?.next && <button onClick={()=>setCursor(sessions.data!.next!)}>Older sessions</button>}
    {cursor && <button onClick={()=>setCursor("")}>Newest sessions</button>}
  </section>;
}
