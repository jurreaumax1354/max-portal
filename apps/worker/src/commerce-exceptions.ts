import { receiptSource, receiptPage, receiptDetail } from "./receipt-queue";
import { jsonBody } from "./marketplace-offers";
import { staffIdentity } from "./access";
import { notificationExceptions } from "./notification-outbox";
import { liveWriter } from "./session-write";
import type { Env } from "./types";

export const exceptionPath = "/api/marketplace/local-exceptions";
const action = "commerce.exception.review";
const reasons = {
  PERMANENT_HOLD: "Evidence frozen for investigation",
  UNDER_REVIEW: "Investigation started",
  EVIDENCE_REQUIRED: "Supporting evidence needed",
  ESCALATED: "Escalated for independent review",
} as const;
const noStore = { "Cache-Control": "no-store" };
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: noStore });
type Row = {
  id: string;
  order_id: string;
  kind: string;
  state: string;
  attempts: number;
  due_ms: number;
  reason: string | null;
};
type Exception = {
  id: string;
  orderId: string;
  category: "Notification delivery" | "Reconciliation";
  state: string;
  kind?: string;
  attempts?: number;
  due?: number;
  reason?: string | null;
  attemptRef?: string | null;
};
const notify = (r: Row): Exception => ({
  id: "notice:" + r.id,
  orderId: r.order_id,
  category: "Notification delivery",
  state: r.state,
  kind: r.kind,
  attempts: r.attempts,
  due: r.state === "held" ? undefined : r.due_ms,
  reason: r.reason,
});

export async function commerceExceptions(request: Request, env: Env) {
  if (env.ENV !== "development" || env.ENVIRONMENT !== "local-evidence")
    return json({ error: "Local exception review is unavailable" }, 404);
  const actor = await staffIdentity(request, env);
  if (!actor) return json({ error: "Staff sign-in required" }, 401);
  if (actor.role !== "Governor")
    return json({ error: "Governor permission required" }, 403);
  if (!["GET", "POST"].includes(request.method))
    return json({ error: "Method not allowed" }, 405);
  const db = env.DB;
  const key = new URL(request.url).searchParams.get("id");
  try {
    if (request.method === "GET" && key === null) {
      const cursor = new URL(request.url).searchParams.get("receipts");
      if (cursor !== null) {
        const before = Number(cursor);
        if (!Number.isSafeInteger(before) || before <= 0)
          return json({ error: "Invalid cursor" }, 400);
        return json(
          await receiptPage(db, before, new URL(request.url).searchParams),
        );
      }
      const [delivery, attempts] = await Promise.all([
        notificationExceptions(db),
        db
          .prepare(
            `SELECT order_id,state,observed_ref FROM marketplace_attempts
          WHERE state IN ('unknown','unavailable','no_match','conflict') ORDER BY checked DESC,order_id LIMIT 101`,
          )
          .all<{
            order_id: string;
            state: string;
            observed_ref: string | null;
          }>(),
      ]);
      return json({
        items: [
          ...(delivery.items as Row[]).map(notify),
          ...attempts.results.slice(0, 100).map((r): Exception => ({
            id: "attempt:" + r.order_id,
            orderId: r.order_id,
            category: "Reconciliation",
            state: r.state,
            attemptRef: r.observed_ref,
          })),
        ],
        more: delivery.more || attempts.results.length > 100,
      });
    }
    if (!key || !/^(notice|attempt|receipt):[A-Za-z0-9_:-]{1,400}$/.test(key))
      return json({ error: "Invalid exception reference" }, 400);
    const isNotice = key.startsWith("notice:");
    const receipt = key.startsWith("receipt:");
    const ref = receipt ? key : key.slice(key.indexOf(":") + 1);
    const resource = "commerce.exception:" + key;
    const source = receipt
      ? receiptSource
      : isNotice
        ? "SELECT order_id FROM notification_outbox WHERE id=? AND state IN ('retry','sending','held')"
        : "SELECT order_id FROM marketplace_attempts WHERE order_id=? AND state IN ('unknown','unavailable','no_match','conflict')";
    const row = await db
      .prepare(source)
      .bind(ref)
      .first<{ order_id: string }>();
    if (!row) return json({ error: "Exception no longer open" }, 404);
    if (request.method === "POST") {
      const body = (await jsonBody(request)) as {
        disposition?: unknown;
        previous?: unknown;
        version?: number;
      } | null;
      if (
        !body ||
        typeof body.disposition !== "string" ||
        (!receipt && body.disposition === "PERMANENT_HOLD") ||
        !Object.hasOwn(reasons, body.disposition) ||
        typeof body.previous !== "string" ||
        !/^[a-f0-9-]{0,36}$/.test(body.previous)
      )
        return json({ error: "Invalid review decision" }, 400);
      const checkLink = receipt && body.version !== undefined;
      if (checkLink && !Number.isSafeInteger(body.version))
        return json({ error: "Invalid journal version" }, 400);
      const result = await db
        .prepare(
          `INSERT INTO access_audit(id,actor,action,resource,status)
        SELECT ?,?,?,?,200 WHERE EXISTS(${source}) AND ${liveWriter}
        AND NOT EXISTS(SELECT 1 FROM access_audit WHERE resource=? AND action='commerce.exception.review:PERMANENT_HOLD')
        AND coalesce((SELECT id FROM access_audit WHERE action GLOB 'commerce.exception.review:*' AND resource=? ORDER BY rowid DESC LIMIT 1),'')=?
        ${checkLink ? "AND coalesce((SELECT max(rowid) FROM marketplace_attempt_events WHERE outcome=?),0)=?" : ""}
        RETURNING id`,
        )
        .bind(
          crypto.randomUUID(),
          actor.id,
          action + ":" + body.disposition,
          resource,
          ref,
          actor.sessionId ?? null,
          actor.sessionId ?? null,
          actor.id,
          resource,
          resource,
          body.previous,
          ...(checkLink
            ? ["stripe-test:" + key.split(":")[1], body.version]
            : []),
        )
        .first();
      return result
        ? json(result, 201)
        : json({ error: "Exception changed; refresh before reviewing" }, 409);
    }
    const [delivery, evidence, reviews] = await Promise.all([
      isNotice
        ? db
            .prepare(
              `SELECT seq,state,attempts,at,reason FROM notification_history WHERE id=? ORDER BY seq DESC LIMIT 51`,
            )
            .bind(ref)
            .all()
        : null,
      receipt
        ? null
        : db
            .prepare(
              `SELECT rowid AS sequence,outcome,recorded_at AS at,
        CASE WHEN outcome GLOB 'stripe-test:*' THEN
          CASE WHEN json_valid(evidence) THEN CASE json_extract(evidence,'$.state')
            WHEN 'refunded' THEN 'Refund evidence'
            WHEN 'disputed' THEN 'Dispute evidence'
            WHEN 'reversed' THEN 'Dispute evidence'
            WHEN 'dispute-closed' THEN 'Dispute evidence'
            WHEN 'dispute-reinstated' THEN 'Dispute evidence'
            ELSE 'Payment evidence' END ELSE 'Payment evidence' END
          ELSE 'Reconciliation' END AS category FROM marketplace_attempt_events
        WHERE order_id=? ORDER BY rowid DESC LIMIT 51`,
            )
            .bind(row.order_id)
            .all(),
      db
        .prepare(
          `SELECT id,actor,substr(action,27) AS disposition,created_at AS at FROM access_audit
        WHERE resource=? AND action GLOB 'commerce.exception.review:*' ORDER BY rowid DESC LIMIT 51`,
        )
        .bind(resource)
        .all<{
          id: string;
          actor: string;
          disposition: keyof typeof reasons;
          at: string;
        }>(),
    ]);
    return json({
      delivery: delivery?.results.slice(0, 50) ?? [],
      ...(receipt
        ? await receiptDetail(db, key)
        : { evidence: evidence!.results.slice(0, 50) }),
      reviews: reviews.results
        .slice(0, 50)
        .map((r) => ({ ...r, reason: reasons[r.disposition] })),
      more:
        Math.max(
          delivery?.results.length ?? 0,
          evidence?.results.length ?? 0,
          reviews.results.length,
        ) > 50,
    });
  } catch {
    return json({ error: "Exception records unavailable" }, 503);
  }
}
