import type { Env } from "./types.js";
import { sha256, staffIdentity } from "./access.js";
import { verifySignedStaffJwt } from "./staff-jwt.js";
import thresholds from "../../../registries/security/alert-thresholds.json";
import cooldowns from "../../../registries/security/alert-cooldowns.json";

/** Audit only bounded route labels and verified identities, never credentials or request bodies. */
export async function auditSecurityDenial(env: Env, request: Request, status: number, correlationId?: string, code?: string): Promise<void> {
  const path = new URL(request.url).pathname;
  if ((status !== 401 && status !== 403) || !/^\/api(?:\/|$)/.test(path)) return;
  let identity = await staffIdentity(request, env);
  const header = request.headers.get("Authorization") ?? "";
  if (!identity && header.startsWith("Bearer ") && header.slice(7).split(".").length === 3) {
    const verified = await verifySignedStaffJwt(header.slice(7), env);
    if (!verified.error) identity = { id: verified.claims.userId, role: verified.claims.role };
  }
  const resource = path === "/api/session" ? "session" : path.startsWith("/api/security/") ? "security.audit" : path.startsWith("/api/governor/") ? "governor" : path === "/api/workflows/history" ? "workflow.history.read"
    : /^\/api\/workflows\/history\//.test(path) ? "workflow.history.detail"
    : /^\/api\/workflows\/requeue\//.test(path) ? "workflow.requeue" : /^\/api\/workflows(?:\/|$)/.test(path) ? "workflow.manage"
    : /^\/api\/projects(?:\/|$)/.test(path) ? "project.orchestration"
    : /^\/api\/registry\/icvs(?:\/|$)/.test(path) ? "icv.registry"
    : /^\/api\/(?:assignments|results|runtime\/(?:assignments|workflows))(?:\/|$)/.test(path) ? "research.runtime" : "api.other";
  const type = status === 401 ? "auth_failure" : "permission_denied";
  const reason = status === 401 ? "authentication_required" : "insufficient_permissions";
  const now = new Date().toISOString();
  const rawIp = request.headers.get("CF-Connecting-IP");
  const ip = rawIp && rawIp.length <= 45 && /^[a-fA-F0-9:.]+$/.test(rawIp) ? rawIp : null;
  const statements = [
    env.DB.prepare("INSERT INTO authorization_audit(id,user_id,role,resource,action,reason,ip_address,created_at) VALUES (?,?,?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), identity?.id ?? null, identity?.role ?? null, resource, request.method, reason, ip, now),
    env.DB.prepare("INSERT INTO security_audit(id,event_type,actor,role,resource,details,created_at) VALUES (?,?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), type, identity?.id ?? null, identity?.role ?? null, resource, JSON.stringify({ reason, correlationId: correlationId ?? crypto.randomUUID(), ...(code ? { code } : {}) }), now),
  ];
  const category = type === "permission_denied" ? "authorization_failures" : path === "/api/session" ? "failed_logins" : null;
  if (category) {
    const limits = thresholds[category];
    const since = new Date(Date.parse(now) - limits.window_minutes * 60000).toISOString();
    for (const severity of ["warning", "critical"] as const) {
      const threshold = limits[severity];
      const fingerprint = await sha256(`${category}:${severity}`);
      const cooldownUntil = new Date(Date.parse(now) + cooldowns[category].cooldown_minutes * 60000).toISOString();
      const counter = `SELECT COUNT(*) FROM security_audit WHERE event_type=? AND (? != 'failed_logins' OR resource='session') AND created_at>=?`;
      statements.push(env.DB.prepare(`UPDATE security_alerts SET count=count+1,last_seen=?,event_count=(${counter})
        WHERE fingerprint=? AND status IN ('open','acknowledged','investigating') AND cooldown_until>? AND (${counter})>=?`)
        .bind(now, type, category, since, fingerprint, now, type, category, since, threshold));
      statements.push(env.DB.prepare(`INSERT INTO security_alerts(id,fingerprint,category,severity,count,event_count,threshold,first_seen,last_seen,cooldown_until,created_at)
        SELECT ?,?,?,?,1,COUNT(*),?,?,?,?,? FROM security_audit
        WHERE event_type=? AND (? != 'failed_logins' OR resource='session') AND created_at>=?
        HAVING COUNT(*)>=? AND NOT EXISTS (SELECT 1 FROM security_alerts WHERE fingerprint=? AND status IN ('open','acknowledged','investigating') AND cooldown_until>?)`)
        .bind(crypto.randomUUID(), fingerprint, category, severity, threshold, now, now, cooldownUntil, now, type, category, since, threshold, fingerprint, now));
    }
  }
  await env.DB.batch(statements);
}
export const visibleAudit = "(actor=? OR (COALESCE(resource,'')!='staff.session' AND event_type NOT IN ('factory_authorized','factory_decision_authorized')))";
export async function getSecuritySummary(env: Env, viewer: string) {
  const now = Date.now();
  const day = new Date(now - 86400000).toISOString();
  const hour = new Date(now - 3600000).toISOString();
  const counts = await env.DB.prepare(`SELECT SUM(CASE WHEN created_at>=? THEN 1 ELSE 0 END) AS lastHour, COUNT(*) AS lastDay
    FROM authorization_audit WHERE created_at>=?`).bind(hour, day).first<{ lastHour: number | null; lastDay: number }>();
  const common = await env.DB.prepare(`SELECT resource,COUNT(*) AS count FROM authorization_audit WHERE created_at>=? GROUP BY resource ORDER BY count DESC,resource LIMIT 5`).bind(day).all<{ resource: string; count: number }>();
  const events = await env.DB.prepare(`SELECT id,event_type AS type,actor,role,resource,details,created_at AS createdAt FROM security_audit WHERE ${visibleAudit} ORDER BY created_at DESC,id DESC LIMIT 100`).bind(viewer).all();
  const alerts = await env.DB.prepare("SELECT id,category,severity,count,event_count AS eventCount,threshold,status,assigned_to AS assignedTo,assigned_by AS assignedBy,assigned_at AS assignedAt,acknowledged_at AS acknowledgedAt,archived_at AS archivedAt,created_at AS createdAt,notes,first_seen AS firstSeen,last_seen AS lastSeen,cooldown_until AS cooldownUntil,resolved_at AS resolvedAt FROM security_alerts ORDER BY last_seen DESC,id DESC LIMIT 100").all();
  return { alerts: alerts.results, scope: "API authentication and authorization denials", lastHour: counts?.lastHour ?? 0, lastDay: counts?.lastDay ?? 0, common: common.results, events: events.results };
}
