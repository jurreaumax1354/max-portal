// Internal pilot. Enqueue only from an authorized, persisted order decision.
// The sender resolves recipient/consent at delivery time; no PII in this store.
type Kind = "order-confirmed" | "refund-confirmed";
type Intent = { orderId: string; kind: Kind; decisionId: string };
type Job = { id: string; order_id: string; kind: Kind; attempts: number };
type Delivery =
  { status: "sent"; receipt: string } | { status: "retry" | "permanent" };
type Sender = {
  // A successful or uncertain send must replay using this same key for the
  // entire recovery window. Without that guarantee, do not retry uncertainty.
  replaySafe: boolean;
  send(job: { key: string; orderId: string; kind: Kind }): Promise<Delivery>;
};
const reference = /^[A-Za-z0-9_-]{1,128}$/;
const limit = 5;
const leaseMs = 60_000;
export async function enqueueNotification(
  db: D1Database,
  intent: Intent,
  now: number,
) {
  if (!reference.test(intent.orderId) || !reference.test(intent.decisionId))
    throw Error("Invalid notification reference");
  const id = [intent.kind, intent.orderId, intent.decisionId].join(":");
  await db
    .prepare(
      "INSERT INTO notification_outbox(id,order_id,kind,due_ms) VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING",
    )
    .bind(id, intent.orderId, intent.kind, now)
    .run();
  return id;
}
export async function deliverNotification(
  db: D1Database,
  sender: Sender,
  clock = Date.now,
) {
  const now = clock();
  // Mark interrupted deliveries without replay guarantees, and exhausted leases,
  // for investigation. Process at most one exceptional or due row per call.
  const held = await db
    .prepare(
      `
    UPDATE notification_outbox SET state='held',lease=NULL,reason='interrupted'
    WHERE id=(SELECT id FROM notification_outbox WHERE due_ms<=?
    AND ((state='sending' AND attempts>=?) OR (state IN ('retry','sending') AND ?=0)) ORDER BY due_ms,id LIMIT 1) RETURNING id
  `,
    )
    .bind(now, limit, Number(sender.replaySafe))
    .first();
  if (held) return "held";
  const lease = crypto.randomUUID();
  const job = await db
    .prepare(
      `
    UPDATE notification_outbox SET state='sending',attempts=attempts+1,due_ms=?,lease=?,reason=NULL
    WHERE id=(SELECT id FROM notification_outbox WHERE state IN ('queued','retry','sending')
    AND due_ms<=? AND attempts<? AND (state='queued' OR ?=1)
    ORDER BY due_ms,id LIMIT 1) RETURNING id,order_id,kind,attempts
  `,
    )
    .bind(now + leaseMs, lease, now, limit, Number(sender.replaySafe))
    .first<Job>();
  if (!job) return "idle";
  let delivery: Delivery;
  try {
    delivery = await sender.send({
      key: job.id,
      orderId: job.order_id,
      kind: job.kind,
    });
  } catch {
    delivery = { status: "retry" };
  }
  const receipt =
    delivery.status === "sent" && reference.test(delivery.receipt)
      ? delivery.receipt
      : null;
  const state = receipt
    ? "sent"
    : delivery.status !== "permanent" &&
        sender.replaySafe &&
        job.attempts < limit
      ? "retry"
      : "held";
  const reason = receipt
    ? null
    : delivery.status === "permanent"
      ? "delivery-rejected"
      : state === "retry"
        ? "delivery-unconfirmed"
        : "manual-review";
  const result = await db
    .prepare(
      `
    UPDATE notification_outbox SET state=?,due_ms=?,lease=NULL,reason=?,receipt=?
    WHERE id=? AND state='sending' AND lease=? RETURNING id
  `,
    )
    .bind(
      state,
      clock() + leaseMs * 2 ** (job.attempts - 1),
      reason,
      receipt,
      job.id,
      lease,
    )
    .first();
  return result ? state : "superseded";
}
// Call only inside an authorized staff workflow. No public route.
export async function notificationExceptions(db: D1Database) {
  const { results } = await db
    .prepare(
      `
    SELECT id,order_id,kind,state,attempts,due_ms,reason FROM notification_outbox
    WHERE state IN ('retry','sending','held') ORDER BY due_ms,id LIMIT 101
  `,
    )
    .all();
  return { items: results.slice(0, 100), more: results.length > 100 };
}
