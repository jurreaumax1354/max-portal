import { inventoryPrefix } from "./private-inventory.js";
import { researchReady, sessionFence } from "./research-authority.js";
import { sha256 } from "./access.js";
import { BoundResearchSourceAdapter, ResearchSourceError } from "./research-source.js";

export type ResearchExecution = { id: string; assignment_id: string; workflow_id: string; actor: string; request_id: string; status: string; started_at: string; retry_count: number; lease_owner: string | null; execution_mode?: "demonstration" | "research" };
type Execution = ResearchExecution;
const leaseDurationMs = 300_000;
const heartbeatIntervalMs = 60_000;
const demoSummary = "Demonstration result: no research was performed.";
const demoPayload = JSON.stringify({ demonstration: true, findings: [], sources: [], note: "This result verifies the runtime path and is not research evidence." });

/** Only the current, unexpired owner can extend its lease. */
export async function heartbeatResearchExecution(db: D1Database, execution: Execution, requireSession = false): Promise<boolean> {
  if (!execution.lease_owner) return false;
  const now = new Date();
  const expires = new Date(now.getTime() + leaseDurationMs).toISOString();
  const renewed = await db.prepare(`UPDATE research_executions SET lease_expires_at=?,expires_at=?
    WHERE id=? AND status='running' AND lease_owner=? AND lease_expires_at>max(?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) AND ${sessionFence(requireSession)} AND ${researchReady} RETURNING id`)
    .bind(expires, expires, execution.id, execution.lease_owner, now.toISOString()).first<{ id: string }>();
  return renewed !== null;
}

/** Stale attempts cannot persist results or change execution state. */
export async function runResearchExecution(db: D1Database, execution: Execution, source?: Fetcher, requireSession = false, inspect?: (approvalRef: string) => Promise<unknown>): Promise<void> {
  if (!execution.lease_owner) return;
  let heartbeat: Promise<void> | undefined;
  const timer = setInterval(() => {
    if (!heartbeat) heartbeat = heartbeatResearchExecution(db, execution, requireSession).then(() => {}).catch(() => {}).finally(() => { heartbeat = undefined; });
  }, heartbeatIntervalMs);
  try {
    if (!await heartbeatResearchExecution(db, execution, requireSession)) return;
    const isResearch = execution.execution_mode === "research";
    let summary = demoSummary, payload = demoPayload;
    const assignment = await db.prepare("SELECT reason FROM icv_assignments WHERE id=?").bind(execution.assignment_id).first<{reason:string|null}>();
    if (!assignment) throw new ResearchSourceError("ASSIGNMENT_NOT_FOUND", false);
    if (assignment.reason?.startsWith(inventoryPrefix)) {
      // Recovery has no request-scoped grant. Never replay a private dispatch or fall back to web search.
      if (!isResearch || !inspect || !requireSession) throw new ResearchSourceError("PRIVATE_APPROVAL_REQUIRED", false);
      summary = "Asset discovery recommendations only. Rights review and Founder publication approval required.";
      payload = JSON.stringify(await inspect(execution.id));
    } else if (isResearch) {
      if (!source) throw new ResearchSourceError("SOURCE_NOT_CONFIGURED", false);
      const workflow = await db.prepare("SELECT name FROM workflows WHERE workflow_id=?").bind(execution.workflow_id).first<{ name: string }>();
      if (!workflow) throw new ResearchSourceError("WORKFLOW_NOT_FOUND", false);
      const adapter = new BoundResearchSourceAdapter(source, workflow.name);
      const result = await adapter.summarize(await adapter.search(workflow.name));
      summary = result.summary;
      payload = JSON.stringify(result);
    }
    const key = `${isResearch ? "research" : "demo"}-${execution.id}`;
    const hash = await sha256(JSON.stringify({ assignmentId: execution.assignment_id, summary, payload: JSON.parse(payload) }));
    if (!await heartbeatResearchExecution(db, execution, requireSession)) return;
    const now = new Date().toISOString();
    await db.prepare(`INSERT INTO workflow_results(result_id,workflow_id,assignment_id,execution_id,icv_id,summary,payload,created_at,request_id,actor,request_hash,origin,lease_owner)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM research_executions
        WHERE id=? AND status='running' AND lease_owner=? AND lease_expires_at>max(?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) AND ${sessionFence(requireSession)} AND ${researchReady})`)
      .bind(crypto.randomUUID(), execution.workflow_id, execution.assignment_id, execution.id, "research-icv", summary, payload, now,
        key, execution.actor, hash, isResearch ? "manual" : "demonstration", execution.lease_owner, execution.id, execution.lease_owner, now).run();
  } catch (cause) {
    const alreadyStored = await db.prepare("SELECT assignment_id FROM workflow_results WHERE workflow_id=?").bind(execution.workflow_id).first<{ assignment_id: string }>().catch(() => null);
    if (alreadyStored?.assignment_id === execution.assignment_id) return;
    const transient = cause instanceof ResearchSourceError ? cause.retriable :
      cause instanceof Error && /SQLITE_BUSY|SQLITE_LOCKED|database is locked|timeout|temporar|network/i.test(cause.message);
    const errorCode = cause instanceof ResearchSourceError ? cause.code : "RUNTIME_004";
    const attempts = execution.retry_count + 1;
    const now = new Date();
    if (transient && attempts < 5) {
      const delay = Math.max([5, 15, 30, 60][attempts - 1]!, cause instanceof ResearchSourceError ? cause.retryAfterSeconds ?? 0 : 0);
      const next = new Date(now.getTime() + delay * 1000).toISOString();
      await db.prepare(`UPDATE research_executions SET retry_count=?,last_error=?,next_retry_at=?,expires_at=?,
        lease_owner=NULL,lease_acquired_at=NULL,lease_expires_at=NULL
        WHERE id=? AND status='running' AND retry_count=? AND lease_owner=? AND lease_expires_at>max(?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) AND ${sessionFence(requireSession)}`)
        .bind(attempts, errorCode, next, next, execution.id, execution.retry_count, execution.lease_owner, now.toISOString()).run();
    } else {
      await db.prepare(`UPDATE research_executions SET status='failed',retry_count=?,last_error=?,failure_reason=?,finished_at=?
        WHERE id=? AND status='running' AND retry_count=? AND lease_owner=? AND lease_expires_at>max(?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) AND ${sessionFence(requireSession)}`)
        .bind(attempts, errorCode, transient ? "RUNTIME_005 maximum retries exceeded" : errorCode, now.toISOString(), execution.id,
          execution.retry_count, execution.lease_owner, now.toISOString()).run();
    }
  } finally {
    clearInterval(timer);
    if (heartbeat) await heartbeat;
    await failLostAuthority(db, execution.id, requireSession);
  }
}

// A system disposition, not a delegated action. A newer lease on the same
// execution cannot restore the originating session. Keep the lease identifier
// for the audit trail; status=failed fences any subsequent commit.
async function failLostAuthority(db: D1Database, id: string, requireSession: boolean, removedActor: string | null = null) {
  await db.prepare(`UPDATE research_executions SET status='failed',failure_reason='AUTH_004: execution authority unavailable',
    last_error='AUTH_004',finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),next_retry_at=NULL
    WHERE id=? AND status='running' AND (actor=? OR NOT ${sessionFence(requireSession)})`).bind(id,removedActor).run();
}

export async function runResearchDemonstration(db: D1Database, execution: Execution): Promise<void> {
  await runResearchExecution(db, { ...execution, execution_mode: "demonstration" });
}

/** Expire leases and atomically return their assignments to the queue. */
export async function sweepExpiredResearchExecutions(db: D1Database, requireSession = false, configured?: (actor: string) => boolean): Promise<void> {
  const now = new Date().toISOString();
  const candidates = await db.prepare(`SELECT e.id,e.actor FROM research_executions e JOIN icv_assignments a ON a.id=e.assignment_id
    WHERE e.status='running' AND a.status='running' AND COALESCE(e.lease_expires_at,e.expires_at)<=?
    AND e.next_retry_at IS NULL ORDER BY e.expires_at LIMIT 20`).bind(now).all<{ id: string; actor: string }>();
  for (const item of candidates.results) {
    await failLostAuthority(db, item.id, requireSession, configured && !configured(item.actor) ? item.actor : null);
    await db.prepare(`UPDATE research_executions SET
      status=CASE WHEN retry_count+1>=5 THEN 'failed' ELSE 'running' END,
      retry_count=retry_count+1,last_error='execution lease expired',
      failure_reason=CASE WHEN retry_count+1>=5 THEN 'RUNTIME_005 maximum retries exceeded' ELSE failure_reason END,
      finished_at=CASE WHEN retry_count+1>=5 THEN ? ELSE finished_at END,
      expires_at=?,lease_owner=NULL,lease_acquired_at=NULL,lease_expires_at=NULL
      WHERE id=? AND status='running' AND next_retry_at IS NULL AND COALESCE(lease_expires_at,expires_at)<=?
      AND ${sessionFence(requireSession)} AND EXISTS (SELECT 1 FROM icv_assignments WHERE id=assignment_id AND status='running')`)
      .bind(now, now, item.id, now).run();
  }
}

/** A single new owner atomically reclaims each due assignment. */
export async function claimPendingResearchExecution(db: D1Database, id: string, requireSession = false): Promise<Execution | null> {
  const now = new Date();
  const expires = new Date(now.getTime() + leaseDurationMs).toISOString();
  await failLostAuthority(db, id, requireSession);
  const owner = crypto.randomUUID();
  const [claim] = await db.batch([db.prepare(`UPDATE research_executions SET lease_owner=?,lease_acquired_at=?,lease_expires_at=?,expires_at=?,next_retry_at=NULL
    WHERE id=? AND status='running' AND lease_owner IS NULL AND expires_at<=? AND (next_retry_at IS NULL OR next_retry_at<=?)
    AND EXISTS (SELECT 1 FROM icv_assignments a JOIN icv_registry i ON i.id=a.icv_id
      WHERE a.id=assignment_id AND a.status='assigned' AND i.status='active')
    AND retry_count<5 AND ${sessionFence(requireSession)} AND ${researchReady}
    RETURNING id,assignment_id,workflow_id,actor,request_id,status,started_at,retry_count,lease_owner,execution_mode`)
    .bind(owner, now.toISOString(), expires, expires, id, now.toISOString(), now.toISOString()),
    db.prepare(`INSERT INTO research_runtime_events(id,workflow_id,assignment_id,icv_id,correlation_id,actor,event_type,created_at,details)
      SELECT ?,e.workflow_id,e.assignment_id,m.icv_id,m.correlation_id,e.actor,'execution_lease_claimed',e.lease_acquired_at,
        json_object('leaseDigest',?,'leaseExpiresAt',e.lease_expires_at,'retryCount',e.retry_count)
      FROM research_executions e JOIN research_runtime_events m ON m.id=e.id AND m.event_type='execution_authorized'
      WHERE e.id=? AND e.lease_owner=?`).bind(crypto.randomUUID(),await sha256(owner),id,owner)]);
  return claim?.results[0] as Execution | undefined ?? null;
}

/** The Worker cron may run later than the minimum retry backoff. */
export async function recoverResearchExecutions(db: D1Database, source?: Fetcher, requireSession = false, configured?: (actor: string) => boolean): Promise<void> {
  await sweepExpiredResearchExecutions(db, requireSession, configured);
  const now = new Date().toISOString();
  const candidates = await db.prepare(`SELECT e.id,e.actor FROM research_executions e JOIN icv_assignments a ON a.id=e.assignment_id
    WHERE e.status='running' AND e.lease_owner IS NULL AND a.status='assigned' AND e.expires_at<=?
    AND (e.next_retry_at IS NULL OR e.next_retry_at<=?) ORDER BY e.expires_at LIMIT 20`).bind(now, now).all<{ id: string; actor: string }>();
  for (const item of candidates.results) {
    if (configured && !configured(item.actor)) {
      await failLostAuthority(db,item.id,requireSession,item.actor);
      continue;
    }
    const claimed = await claimPendingResearchExecution(db, item.id, requireSession);
    if (claimed) await runResearchExecution(db, claimed, source, requireSession);
  }
}
