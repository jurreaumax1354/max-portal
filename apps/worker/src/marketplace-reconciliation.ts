import { settleOrder } from "./marketplace";
import type { Env } from "./types";

type Attempt = {
  id: string;
  customer_id: string;
  price_minor: number;
  currency: string;
  accepted_terms: string;
  checkout_return_url: string;
  provider_ref: string | null;
  observed_ref: string | null;
  state: string;
};
type Receipt = {
  id: string;
  url: string | null;
  orderId: string;
  customerId: string;
  amount: number;
  currency: string;
  title: string;
  returnUrl: string;
};
const sessionId = (s: unknown): s is string =>
  typeof s === "string" && /^cs_test_[a-zA-Z0-9]{1,192}$/.test(s);

import { commercialClearance, hasCommercialClearance } from "../../../icvs/mmos/marketplace-hold";

const pending = `SELECT o.*,a.state,a.observed_ref FROM marketplace_orders o
 JOIN marketplace_attempts a ON a.order_id=o.id
 WHERE o.status='pending' AND o.review_ref_hash IS NOT NULL AND json_extract(o.accepted_terms,'$.artifactVersionId') IS NOT NULL`;

// The adapter supplies one complete, unpaginated receipt. Never link from a
// partial batch or allow an oversized response to exhaust Worker resources.
const maxReceiptBytes = 256 * 1024;
const maxCandidates = 1024;

async function readReceipt(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let body = "";
  let complete = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        complete = true;
        return JSON.parse(body + decoder.decode());
      }
      size += value.byteLength;
      if (size > maxReceiptBytes) throw new Error("Receipt byte limit exceeded");
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    if (!complete) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function journal(db: D1Database, orderId: string, outcome: string, evidence: object) {
  await db
    .prepare("INSERT INTO marketplace_attempt_events(order_id,outcome,evidence) VALUES(?,?,?)")
    .bind(orderId, outcome, JSON.stringify(evidence))
    .run();
}

async function observe(
  db: D1Database,
  row: Attempt,
  refs: unknown[] | null,
  mismatch = false,
  incomplete = false,
) {
  const eligible = refs?.filter(sessionId) ?? [];
  const candidates = Array.from(new Set(eligible)).sort();
  const candidate = refs?.length === 1 && sessionId(refs[0]) ? refs[0] : null;
  const conflict =
    incomplete ||
    mismatch ||
    !candidate ||
    [row.provider_ref, row.observed_ref].some((ref) => ref !== null && ref !== candidate);
  const result = await db.batch<{ state: string }>([
    db
      .prepare(
        `UPDATE marketplace_attempts SET checked=?,
       state=CASE WHEN ? OR (observed_ref IS NOT NULL AND observed_ref IS NOT ?) THEN 'conflict' ELSE 'observed' END,
       observed_ref=coalesce(observed_ref,?)
       WHERE order_id=? AND state<>'conflict' RETURNING state`,
      )
      .bind(Date.now(), Number(conflict), candidate, conflict ? null : candidate, row.id),
    db
      .prepare(
        "INSERT INTO marketplace_attempt_events(order_id,outcome,evidence) VALUES(?, 'lookup_result', ?)",
      )
      .bind(
        row.id,
        JSON.stringify({
          candidates,
          receivedCount: refs?.length ?? null,
          eligibleCount: refs ? eligible.length : null,
          duplicateCount: refs ? eligible.length - candidates.length : null,
          invalidCount: refs ? refs.length - eligible.length : null,
          outcome: incomplete ? "incomplete" : conflict ? "conflict" : "observed",
        }),
      ),
  ]);
  return result[0].results[0]?.state === "observed";
}

async function recover(env: Env, row: Attempt): Promise<Receipt | null> {
  const db = env.DB;
  let outcome = "unavailable";
  try {
    const response = await env.PAYMENTS!.fetch(
      "https://payments.internal/receipts/" + encodeURIComponent(row.id),
      { signal: AbortSignal.timeout(10_000) },
    );
    if (!response.ok) {
      await journal(db, row.id, "lookup_unavailable", {
        httpStatus: response.status,
      });
      return null;
    }
    let data: {
      testMode?: unknown;
      matches?: Receipt[];
      complete?: unknown;
      hasMore?: unknown;
      nextCursor?: unknown;
    } | null;
    try {
      data = (await readReceipt(response)) as typeof data;
    } catch {
      // An unreadable receipt may hide additional candidates.
      await observe(db, row, null, false, true);
      return null;
    }
    if (data?.testMode !== true || !Array.isArray(data.matches)) {
      await observe(db, row, null, true, true);
      return null;
    }
    if (data.matches.length > maxCandidates) {
      await db.batch([
        db
          .prepare("UPDATE marketplace_attempts SET state='conflict',checked=? WHERE order_id=?")
          .bind(Date.now(), row.id),
        db.prepare("INSERT INTO marketplace_attempt_events(order_id,outcome,evidence) VALUES(?,?,?)").bind(
          row.id,
          "lookup_incomplete",
          JSON.stringify({
            receivedCount: data.matches.length,
            maxCandidates,
          }),
        ),
      ]);
      return null;
    }
    const refs = data.matches.map((m) => m?.id);
    if (
      (data.complete !== undefined && data.complete !== true) ||
      (data.hasMore !== undefined && data.hasMore !== false) ||
      (data.nextCursor !== undefined && data.nextCursor !== null) ||
      response.status !== 200
    ) {
      await observe(db, row, refs, false, true);
      return null;
    }
    if (!refs.length) {
      await journal(db, row.id, "lookup_no_match", { receivedCount: 0 });
      outcome = "no_match";
      return null;
    }
    const [match] = data.matches;
    const mismatch =
      match?.orderId !== row.id ||
      match.customerId !== row.customer_id ||
      match.amount !== row.price_minor ||
      match.currency !== row.currency ||
      match.title !== JSON.parse(row.accepted_terms).releaseTitle ||
      match.returnUrl !== row.checkout_return_url;
    if (!(await observe(db, row, refs, mismatch))) return null;
    // Only persist a link. The normal capture verifier is the sole authority on payment.
    const linked = await db
      .prepare(
        `UPDATE marketplace_orders SET provider_ref=?
      WHERE id=? AND customer_id=? AND status='pending' AND review_ref_hash IS NOT NULL
      AND accepted_terms=? AND (provider_ref IS NULL OR provider_ref=?) AND ${commercialClearance} RETURNING id`,
      )
      .bind(match.id, row.id, row.customer_id, row.accepted_terms, match.id)
      .first();
    return linked ? match : null;
  } catch {
    return null;
  } finally {
    await db
      .prepare(
        `UPDATE marketplace_attempts SET state=?,checked=? WHERE order_id=?
      AND state NOT IN ('linked','conflict')`,
      )
      .bind(outcome, Date.now(), row.id)
      .run();
  }
}

// beginCheckout has already locked the owner-scoped order and frozen the payload.
// Consume the single dispatch right before crossing the service boundary.
export function guardedCheckout(env: Env): Env {
  const payments = env.PAYMENTS;
  if (!payments) return env;
  const fetch = async (url: string, init: RequestInit) => {
    const id = new Headers(init.headers).get("Idempotency-Key");
    if (url !== "https://payments.internal/checkout" || !id) throw new Error("Invalid initiation");
    const db = env.DB;
    const row = await db
      .prepare(pending + " AND o.id=? AND o.checkout_claim IS NOT NULL")
      .bind(id)
      .first<Attempt>();
    if (!row || row.state === "conflict") return new Response(null, { status: 409 });
    const first = await db
      .prepare(
        `UPDATE marketplace_attempts SET state='unknown',checked=?
      WHERE order_id=? AND state='ready' AND ${commercialClearance} RETURNING order_id`,
      )
      .bind(Date.now(), id)
      .first();
    if (!first) {
      const receipt = await recover(env, row);
      return receipt?.url
        ? Response.json({ id: receipt.id, url: receipt.url, testMode: true })
        : new Response(null, { status: 409 });
    }
    if (!(await hasCommercialClearance(db.withSession("first-primary"))))
      return new Response(null, { status: 409 });
    const response = await payments.fetch(url, init);
    if (!response.ok) return response;
    const result = await response.json<{ id: string; testMode: boolean }>();
    if (result.testMode !== true || !(await observe(db, row, [result.id])))
      return new Response(null, { status: 409 });
    return Response.json(result);
  };
  return { ...env, PAYMENTS: { fetch } as unknown as Fetcher };
}

export async function recoverAttempts(env: Env) {
  if (!env.PAYMENTS || env.ENVIRONMENT !== "staging") return;
  const rows = await env.DB.prepare(
    pending +
      ` AND a.state NOT IN ('conflict','linked')
    AND coalesce(o.checkout_claim_until,0)<=? ORDER BY a.checked,o.id LIMIT 20`,
  )
    .bind(Date.now())
    .all<Attempt>();
  for (const row of rows.results) await recover(env, row);

  // Keep conflicts and historical orders out of the payment poll queue.
  const linked = await env.DB.prepare(
    `SELECT o.* FROM marketplace_orders o
    JOIN marketplace_attempts a ON a.order_id=o.id AND a.observed_ref=o.provider_ref
    WHERE a.state='linked' AND o.status IN ('pending','paid')
      AND coalesce(o.checkout_claim_until,0)<=? ORDER BY o.checked_at,o.id LIMIT 50`,
  )
    .bind(Date.now())
    .all<Parameters<typeof settleOrder>[2] & { customer_id: string }>();
  for (const order of linked.results) {
    try {
      await settleOrder(env, order.customer_id, order);
    } catch {
      await env.DB.prepare("UPDATE marketplace_orders SET checked_at=? WHERE id=?")
        .bind(Date.now(), order.id)
        .run();
    }
  }
}
