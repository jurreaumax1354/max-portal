import { academyFactoryRegistration } from "../../../icvs/mii-readiness.js";
import { allowsUnboundFixture } from "./session-write.js";
import { staffStillConfigured } from "./access.js";
import type { Env } from "./types.js";

export const literaryProductId = "max-unification-of-dualities";
export const privateProductIds = [academyFactoryRegistration.productId, literaryProductId];
export const isPrivateProduct = (id: string) => privateProductIds.includes(id);

// Record once, in the intake transaction. A later activation or timer cannot
// replace the issuer. The session identifier is not a bearer credential.
export function factoryGrant(db: D1Database, product: string, actor: string, session: string | undefined, decision = false) {
  return db.prepare(`INSERT INTO security_audit(id,event_type,resource,actor,role,details,created_at)
    SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM staff_sessions WHERE id=? AND user_id=? AND role='Governor'
      AND revoked_at IS NULL AND expires_at>(julianday('now')-2440587.5)*86400000) THEN ? END,?,?,'Governor',json_object('sessionId',?),strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE ? IS NOT NULL AND ? NOT IN (?,?) ON CONFLICT(id) DO NOTHING`)
    .bind((decision ? "factory-decision-" : "factory-grant-")+product, session ?? null, actor, decision ? "factory_decision_authorized" : "factory_authorized", product, actor, session ?? null, session ?? null, product, ...privateProductIds);
}

export async function factoryAuthorized(env: Env, product: string) {
  if (isPrivateProduct(product)) return false;
  const grants = await env.DB.prepare(`SELECT a.event_type AS kind,a.actor,s.id AS live FROM security_audit a
    LEFT JOIN staff_sessions s ON s.id=json_extract(a.details,'$.sessionId') AND s.user_id=a.actor
      AND s.role='Governor' AND s.revoked_at IS NULL AND s.expires_at>(julianday('now')-2440587.5)*86400000
    WHERE a.id IN (?,?) AND a.resource=? AND a.event_type IN ('factory_authorized','factory_decision_authorized')`)
    .bind("factory-grant-"+product,"factory-decision-"+product,product).all<{kind:string;actor:string;live:string|null}>();
  if (!allowsUnboundFixture(env) && !grants.results.some(row=>row.kind==="factory_authorized")) return false;
  return grants.results.every(row=>!!row.live && staffStillConfigured(row.actor,"Governor",new Request("https://factory.internal"),env));

}
// productExpression is an internal SQL column, never supplied by a request.
export function factoryFence(env: Env, productExpression: string) {
  const marker = `a.id='factory-grant-'||${productExpression} AND a.resource=${productExpression} AND a.event_type='factory_authorized'`;
  const live = `EXISTS(SELECT 1 FROM security_audit a JOIN staff_sessions s ON s.id=json_extract(a.details,'$.sessionId')
    WHERE ${marker} AND s.user_id=a.actor AND s.role='Governor' AND s.revoked_at IS NULL
    AND s.expires_at>(julianday('now')-2440587.5)*86400000)`;
  const origin = allowsUnboundFixture(env) ? `(${live} OR NOT EXISTS(SELECT 1 FROM security_audit a WHERE ${marker}))` : live;
  return `(${productExpression} NOT IN ('${academyFactoryRegistration.productId}','${literaryProductId}') AND ${origin} AND NOT EXISTS(SELECT 1 FROM security_audit d WHERE d.id='factory-decision-'||${productExpression}
    AND NOT EXISTS(SELECT 1 FROM staff_sessions s WHERE s.id=json_extract(d.details,'$.sessionId') AND s.user_id=d.actor AND s.role='Governor'
      AND s.revoked_at IS NULL AND s.expires_at>(julianday('now')-2440587.5)*86400000)))`;
}
