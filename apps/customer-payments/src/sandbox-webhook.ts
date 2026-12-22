// Standalone sandbox receiver. Do not mount on the private checkout Worker.
import { commercialClearance } from "../../../icvs/mmos/marketplace-hold";
import { projection } from "../../../icvs/mmos/financial-receipts";
import { retain } from "./local-receipts";
import { verifiedCapture } from "./index";
import type { PaymentEvidence } from "../../../icvs/mmos/payment-evidence";
type Sandbox = {
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  DB: D1Database;
  PILOT: D1Database;
  // Only the disposable local pilot opts into pre-link custody.
  LOCAL_RECEIPTS?: "local-evidence";
  ENVIRONMENT: string;
};
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const id = (v: unknown, prefix: string): v is string =>
  typeof v === "string" &&
  v.startsWith(prefix) &&
  /^[A-Za-z0-9_]{4,192}$/.test(v);
const encoder = new TextEncoder();
export async function signed(request: Request, secret: string) {
  const header = request.headers.get("Stripe-Signature") ?? "";
  if (header.length > 2048 || !request.body) return;
  const parts = header.split(",").map((s) => s.trim());
  const times = parts.filter((s) => s.startsWith("t="));
  if (times.length !== 1 || !/^t=\d{10}$/.test(times[0])) return;
  const timestamp = times[0].slice(2);
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300) return;
  const reader = request.body.getReader();
  const prefix = encoder.encode(timestamp + ".");
  const bytes = new Uint8Array(256 * 1024 + prefix.length);
  bytes.set(prefix);
  let offset = prefix.length;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    if (offset + chunk.value.length > bytes.length) {
      await reader.cancel();
      return;
    }
    bytes.set(chunk.value, offset);
    offset += chunk.value.length;
  }
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  for (const token of parts) {
    if (!/^v1=[a-f0-9]{64}$/.test(token)) continue;
    const sig = Uint8Array.from(token.slice(3).match(/../g)!, (x) =>
      parseInt(x, 16),
    );
    if (
      await crypto.subtle.verify("HMAC", key, sig, bytes.subarray(0, offset))
    ) {
      const raw = bytes.subarray(prefix.length, offset);
      const event: unknown = JSON.parse(
        new TextDecoder("utf-8", { ignoreBOM: true, fatal: true }).decode(raw),
      );
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", raw)),
        (v) => v.toString(16).padStart(2, "0"),
      ).join("");
      return { event, digest };
    }
  }
}

const states = new Map<string, PaymentEvidence["state"]>([
  ["checkout.session.completed", "captured"],
  ["checkout.session.async_payment_succeeded", "captured"],
  ["checkout.session.expired", "cancelled"],
  ["checkout.session.async_payment_failed", "failed"],
  ["payment_intent.payment_failed", "failed"],
  ["payment_intent.canceled", "cancelled"],
  ["payment_intent.amount_capturable_updated", "authorized"],
  ["charge.refunded", "refunded"],
  ["charge.dispute.created", "disputed"],
  ["charge.dispute.funds_withdrawn", "reversed"],
  ["charge.dispute.closed", "dispute-closed"],
  ["charge.dispute.funds_reinstated", "dispute-reinstated"],
]);

// Signed notifications are evidence, never instructions to grant access or pay.
export async function sandboxWebhook(
  request: Request,
  env: Sandbox,
): Promise<Response> {
  const reply = (status: number) => new Response(null, { status });
  if (
    env.ENVIRONMENT !== "sandbox" ||
    !env.STRIPE_SECRET_KEY?.startsWith("sk_test_") ||
    !env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_")
  )
    return reply(503);
  if (request.method !== "POST") return reply(405);
  const payload = await signed(request, env.STRIPE_WEBHOOK_SECRET).catch(
    () => null,
  );
  if (!payload) return reply(400);
  const { event, digest } = payload;
  if (
    !object(event) ||
    event.livemode !== false ||
    event.account ||
    event.context ||
    !id(event.id, "evt_") ||
    typeof event.type !== "string" ||
    typeof event.created !== "number" ||
    !Number.isSafeInteger(event.created) ||
    event.created <= 0 ||
    event.created > Date.now() / 1000 + 300 ||
    !object(event.data) ||
    !object(event.data.object)
  )
    return reply(400);
  const data = event.data.object;
  let state = states.get(event.type);
  const local = env.LOCAL_RECEIPTS === "local-evidence";
  if (!state && !(local && event.type === "charge.dispute.updated"))
    return reply(204);
  if (data.livemode !== false) return reply(400);
  const expectedType = event.type.startsWith("checkout.")
    ? "checkout.session"
    : event.type.startsWith("payment_intent.")
      ? "payment_intent"
      : event.type === "charge.refunded"
        ? "charge"
        : "dispute";
  if (data.object !== expectedType) return reply(400);
  const outcome = "stripe-test:" + event.id;
  const db = env.PILOT;
  const prior = () =>
    db
      .prepare(
        "SELECT evidence FROM marketplace_attempt_events WHERE outcome=? LIMIT 1",
      )
      .bind(outcome)
      .first<string>("evidence");
  const replay = (value: string) =>
    reply(JSON.parse(value).digest === digest ? 200 : 409);
  try {
    const receipt = local
      ? await retain(
          db,
          projection(event.id, digest, event.type, event.created * 1000, data),
        )
      : null;
    async function hold(reason: string) {
      await receipt?.issue(reason);
      return reply(409);
    }
    if (receipt?.conflict) return await hold("Event identity conflict");
    if (!state) return await hold("Update requires dispute verification");
    const existing = await prior();
    if (existing) return replay(existing);
    const get = async (path: string) => {
      const r = await fetch(
        "https://api.stripe.com/v1/checkout/sessions" + path,
        {
          headers: { Authorization: "Bearer " + env.STRIPE_SECRET_KEY },
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        },
      );
      if (!r.ok) throw Error();
      const value: unknown = await r.json();
      if (!object(value)) throw Error();
      return value;
    };
    const checkout = event.type.startsWith("checkout.session.");
    const intent = event.type.startsWith("payment_intent.")
      ? data.id
      : data.payment_intent;
    let sessionId = data.id;
    if (!checkout) {
      if (!id(intent, "pi_")) return reply(400);
      const list = await get("?limit=2&payment_intent=" + intent);
      if (
        list.has_more !== false ||
        !Array.isArray(list.data) ||
        list.data.length !== 1 ||
        !object(list.data[0])
      )
        return await hold("Missing or ambiguous session");
      sessionId = list.data[0].id;
    }
    if (!id(sessionId, "cs_test_")) return reply(400);
    const row = await env.DB.prepare(
      "SELECT order_id,customer_id,session_id,amount,currency FROM checkout_sessions WHERE session_id=?",
    )
      .bind(sessionId)
      .first<{
        order_id: string;
        customer_id: string;
        session_id: string;
        amount: number;
        currency: string;
      }>();
    if (!row) return await hold("Missing checkout");
    if (
      local &&
      object(data.metadata) &&
      ((data.metadata.customerId !== undefined &&
        data.metadata.customerId !== row.customer_id) ||
        (data.metadata.orderId !== undefined &&
          data.metadata.orderId !== row.order_id))
    )
      return await hold("Owner or order conflict");
    const session = await get(
      "/" + sessionId + "?expand%5B%5D=payment_intent.latest_charge",
    );
    if (
      session.id !== sessionId ||
      session.livemode !== false ||
      session.mode !== "payment" ||
      session.amount_total !== row.amount ||
      session.currency !== row.currency.toLowerCase() ||
      session.client_reference_id !== row.order_id ||
      !object(session.metadata) ||
      session.metadata.orderId !== row.order_id
    )
      return await hold("Transaction evidence mismatch");
    const pi = session.payment_intent;
    if (checkout) {
      if (
        state === "captured" &&
        data.payment_status === "paid" &&
        !id(data.payment_intent, "pi_")
      )
        return await hold("Transaction evidence mismatch");
      if (data.payment_intent && (!object(pi) || data.payment_intent !== pi.id))
        return await hold("Transaction evidence mismatch");
      if (
        state === "captured" &&
        data.payment_status !== "paid" &&
        !(
          event.type === "checkout.session.completed" &&
          data.payment_status === "unpaid"
        )
      )
        return await hold("Transaction evidence mismatch");
      if (
        data.amount_total !== row.amount ||
        data.currency !== session.currency ||
        data.client_reference_id !== row.order_id ||
        !object(data.metadata) ||
        data.metadata.orderId !== row.order_id
      )
        return await hold("Transaction evidence mismatch");
      if (
        event.type === "checkout.session.completed" &&
        data.payment_status === "unpaid"
      )
        state = "pending";
    } else if (
      !object(pi) ||
      pi.id !== intent ||
      pi.livemode !== false ||
      data.currency !== session.currency
    )
      return await hold("Transaction evidence mismatch");
    const evidence: PaymentEvidence = {
      eventId: event.id,
      at: event.created * 1000,
      orderId: row.order_id,
      amount: row.amount,
      currency: row.currency,
      sessionId,
      state,
    };
    if (
      [
        "captured",
        "refunded",
        "disputed",
        "reversed",
        "dispute-closed",
        "dispute-reinstated",
      ].includes(state)
    ) {
      if (
        !object(pi) ||
        !id(pi.id, "pi_") ||
        !object(pi.latest_charge) ||
        pi.latest_charge.payment_intent !== pi.id
      )
        return await hold("Transaction evidence mismatch");
      const capture = verifiedCapture(row, session);
      if (!id(capture.captureId, "ch_"))
        return await hold("Transaction evidence mismatch");
      evidence.captureId = capture.captureId;
      // A delayed completion can arrive after a refund. Preserve that observation.
      if (capture.refunded > 0) evidence.refunded = capture.refunded;
      if (state === "refunded") {
        if (
          data.id !== capture.captureId ||
          data.amount !== row.amount ||
          typeof data.amount_refunded !== "number" ||
          !Number.isSafeInteger(data.amount_refunded) ||
          data.amount_refunded < 1 ||
          data.amount_refunded > capture.refunded
        )
          return await hold("Transaction evidence mismatch");
        evidence.refunded = data.amount_refunded;
      } else if (state !== "captured") {
        if (state === "dispute-closed") {
          if (
            data.status !== "won" &&
            data.status !== "lost" &&
            data.status !== "warning_closed"
          )
            return await hold("Transaction evidence mismatch");
          evidence.disputeResolution = data.status;
        }
        if (
          data.charge !== capture.captureId ||
          !id(data.id, "dp_") ||
          typeof data.amount !== "number" ||
          !Number.isSafeInteger(data.amount) ||
          data.amount < 1 ||
          data.amount > row.amount
        )
          return await hold("Transaction evidence mismatch");
        evidence.disputeId = data.id;
        evidence.disputeMinor = data.amount;
      }
    } else if (!checkout && data.amount !== row.amount)
      return await hold("Transaction evidence mismatch");
    const result = await db
      .prepare(
        `INSERT INTO marketplace_attempt_events(order_id,outcome,evidence)
 SELECT o.id,?,? FROM marketplace_orders o JOIN marketplace_attempts a ON a.order_id=o.id
 WHERE o.id=? AND o.customer_id=? AND o.price_minor=? AND o.currency=? AND o.provider_ref=?
 AND o.review_ref_hash IS NOT NULL AND o.accepted_terms IS NOT NULL
 AND a.state='linked' AND a.observed_ref=o.provider_ref
 AND NOT EXISTS(SELECT 1 FROM marketplace_attempt_events WHERE outcome=?)
 ${state === "captured" || state === "authorized" ? `AND ${commercialClearance}` : ""}
 ${
   receipt
     ? `AND EXISTS(SELECT 1 FROM access_audit WHERE id=? AND resource=? AND action='commerce.test.receipt')
 AND NOT EXISTS(SELECT 1 FROM access_audit WHERE resource=? AND action='commerce.exception.review:PERMANENT_HOLD')
 AND NOT EXISTS(SELECT 1 FROM access_audit WHERE action='commerce.test.receipt' AND id GLOB ? AND id<>?)`
     : ""
 }
 RETURNING order_id`,
      )
      .bind(
        outcome,
        JSON.stringify({ ...evidence, digest }),
        row.order_id,
        row.customer_id,
        row.amount,
        row.currency,
        sessionId,
        outcome,
        ...(receipt
          ? [
              receipt.id,
              receipt.resource,
              "commerce.exception:" + receipt.id,
              "receipt:" + event.id + ":*",
              receipt.id,
            ]
          : []),
      )
      .first();
    if (result) return reply(200);
    const winner = await prior();
    return winner
      ? replay(winner)
      : await hold("Missing or inconsistent reviewed order or attempt");
  } catch {
    return reply(503);
  }
}

export default { fetch: sandboxWebhook } satisfies ExportedHandler<Sandbox>;
