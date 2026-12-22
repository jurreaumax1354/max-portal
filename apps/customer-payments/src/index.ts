import { refundPosition } from "../../../icvs/mmos/refunds";

import {nativeCheckout,type NativeConfig} from "./native";
interface Env extends NativeConfig {
  DB: D1Database;
  STRIPE_SECRET_KEY: string;
  MARKETPLACE_ORIGIN: string;
}

interface PaymentRow {
  adapter?: string;
  order_id: string;
  customer_id: string;
  amount: number;
  currency: string;
  title: string;
  return_url: string;
  created_at: number;
  session_id: string | null;
  session_url: string | null;
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function stripe(env: Env, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${env.STRIPE_SECRET_KEY}`);
  const response = await fetch(`https://api.stripe.com/v1/${path}`, { ...init, headers, signal: AbortSignal.timeout(8_000) });
  if (!response.ok) throw new Error("Stripe request failed");
  const data: unknown = await response.json();
  if (!record(data) || data.livemode !== false) throw new Error("Invalid test-mode Stripe response");
  return data;
}

async function checkout(request: Request, env: Env) {
  if (Number(request.headers.get("Content-Length") ?? 0) > 8192) return json({ error: "Invalid request" }, 400);
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > 8192) return json({ error: "Invalid request" }, 400);
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return json({ error: "Invalid request" }, 400); }
  if (!record(data) || typeof data.orderId !== "string" || !uuid.test(data.orderId) ||
      request.headers.get("Idempotency-Key") !== data.orderId ||
      typeof data.customerId !== "string" || !/^customer:[a-f0-9]{64}$/.test(data.customerId) ||
      !Number.isSafeInteger(data.amount) || Number(data.amount) < 1 || Number(data.amount) > 99_999_999 ||
      typeof data.currency !== "string" || !/^[A-Z]{3}$/.test(data.currency) ||
      typeof data.title !== "string" || !data.title.trim() || data.title.length > 200 ||
      typeof data.returnUrl !== "string") return json({ error: "Invalid request" }, 400);
  const expected = new URL("/account", env.MARKETPLACE_ORIGIN);
  expected.searchParams.set("order", data.orderId);
  if (data.returnUrl !== expected.toString() || expected.protocol !== "https:") return json({ error: "Invalid return URL" }, 400);

  if(env.SANDBOX_PROVIDER){
    if(data.step!==undefined && data.step!=="confirm")return json({error:"Invalid step"},400);
    const order={orderId:data.orderId,customerId:data.customerId,amount:Number(data.amount),currency:data.currency,returnUrl:data.returnUrl};
    return json(await nativeCheckout(env,order,data.step==="confirm"?"confirm":"start",typeof data.nonce==="string"?data.nonce:undefined));
  }
  await env.DB.prepare("INSERT OR IGNORE INTO checkout_sessions(order_id,customer_id,amount,currency,title,return_url,created_at) VALUES (?,?,?,?,?,?,?)")
    .bind(data.orderId, data.customerId, data.amount, data.currency, data.title, data.returnUrl, Date.now()).run();
  const row = await env.DB.prepare("SELECT * FROM checkout_sessions WHERE order_id=?").bind(data.orderId).first<PaymentRow>();
  if (!row || (row.adapter!==undefined && row.adapter!=="stripe_checkout") || row.customer_id !== data.customerId || row.amount !== data.amount || row.currency !== data.currency || row.title !== data.title || row.return_url !== data.returnUrl) return json({ error: "Order details changed" }, 409);
  if (row.session_id) {
    if (row.session_url) return json({ id: row.session_id, url: row.session_url, testMode: true });
    return json({ error: "Checkout requires support" }, 409);
  }
  // Stripe may discard idempotency keys after 24 hours. An ambiguous older request
  // must be investigated instead of creating another potentially payable session.
  if (Date.now() - row.created_at >= 23 * 60 * 60 * 1000) return json({ error: "Checkout requires support" }, 409);
  const form = new URLSearchParams({
    mode: "payment", success_url: row.return_url, cancel_url: row.return_url,
    client_reference_id: row.order_id, "metadata[orderId]": row.order_id,
    "payment_method_types[0]": "card", "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": row.currency.toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(row.amount),
    "line_items[0][price_data][product_data][name]": row.title,
  });
  const session = await stripe(env, "checkout/sessions", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": row.order_id }, body: form });
  if (typeof session.id !== "string" || !/^cs_test_[A-Za-z0-9]+$/.test(session.id) ||
      typeof session.url !== "string" || new URL(session.url).origin !== "https://checkout.stripe.com") throw new Error("Invalid Stripe checkout");
  await env.DB.prepare("UPDATE checkout_sessions SET session_id=?,session_url=? WHERE order_id=? AND session_id IS NULL")
    .bind(session.id, session.url, row.order_id).run();
  const saved = await env.DB.prepare("SELECT * FROM checkout_sessions WHERE order_id=?").bind(row.order_id).first<PaymentRow>();
  if (!saved || saved.session_id !== session.id || saved.session_url !== session.url) throw new Error("Checkout changed concurrently");
  return json({ id: session.id, url: session.url, testMode: true });
}

type ExpectedSession = Pick<PaymentRow, "order_id" | "amount" | "currency" | "session_id">;

function verifySession(row: ExpectedSession, session: Record<string, unknown>) {
  if (!row.session_id || session.id !== row.session_id || session.livemode !== false ||
      session.client_reference_id !== row.order_id || !record(session.metadata) ||
      session.metadata.orderId !== row.order_id || session.amount_total !== row.amount ||
      session.currency !== row.currency.toLowerCase()) throw new Error("Payment evidence mismatch");
}

// Internal reconciliation snapshot. Keep the checkout HTTP contract unchanged.
export function verifiedCapture(row: ExpectedSession, session: Record<string, unknown>) {
  verifySession(row, session);
  const intent = session.payment_intent;
  const charge = record(intent) ? intent.latest_charge : null;
  if (session.payment_status !== "paid" ||
      session.status !== "complete" || !record(intent) || intent.livemode !== false || intent.status !== "succeeded" ||
    !record(charge) || charge.livemode !== false || charge.status !== "succeeded" || charge.paid !== true ||
    charge.amount !== row.amount || charge.currency !== row.currency.toLowerCase() ||
    typeof charge.id !== "string" || !charge.id.trim() || charge.captured !== true || charge.amount_captured !== row.amount ||
    typeof charge.amount_refunded !== "number") throw new Error("Invalid charge evidence");
  const position = refundPosition(row.amount, charge.amount_refunded);
  if (charge.refunded !== (position.status === "refunded")) throw new Error("Refund status mismatch");
  return Object.freeze({ ...position, orderId: row.order_id, currency: row.currency, captureId: charge.id });
}

// Private service binding only. Never POST a checkout to discover an outcome.
async function receipt(orderId: string, env: Env) {
  const row = await env.DB.prepare("SELECT * FROM checkout_sessions WHERE order_id=?")
    .bind(orderId).first<PaymentRow>();
  if (!row?.session_id) return json({ testMode: true, matches: [] });
  const session = await stripe(env, `checkout/sessions/${encodeURIComponent(row.session_id)}`);
  verifySession(row, session);
  return json({ testMode: true, matches: [{
    id: row.session_id, orderId, customerId: row.customer_id, amount: row.amount,
    currency: row.currency, title: row.title, returnUrl: row.return_url,
    url: session.status === "open" && session.payment_status === "unpaid" ? row.session_url : null,
  }] });
}

async function watermark(db:D1Database,order:string){
  return db.prepare("SELECT max(seq) seq FROM sandbox_notifications WHERE order_id=?").bind(order).first<number>("seq");
}
async function observed(db:D1Database,order:string,seq:number|null){
  if(seq) await db.prepare("UPDATE sandbox_notifications SET processing='observed' WHERE order_id=? AND seq<=? AND processing='pending'").bind(order,seq).run();
}
async function payment(id: string, env: Env) {
  if (!/^cs_test_[A-Za-z0-9]+$/.test(id)) return json({ error: "Not found" }, 404);
  const row = await env.DB.prepare("SELECT * FROM checkout_sessions WHERE session_id=?").bind(id).first<PaymentRow>();
  if (!row) return json({ error: "Not found" }, 404);
  const seq=row.adapter==="stripe_checkout"?await watermark(env.DB,row.order_id):null;
  const session = await stripe(env, `checkout/sessions/${encodeURIComponent(id)}?expand%5B%5D=payment_intent.latest_charge`);
  let status = session.status === "expired" ? "failed" : "pending";
  let captureId: string | undefined;
  if (session.payment_status === "paid") {
    const capture = verifiedCapture(row, session);
    status = capture.status;
    captureId = capture.captureId;
  } else {
    verifySession(row, session);
  }
  if(row.adapter==="stripe_checkout"){
    const kinds=status==="paid"||status==="refunded"?["payment_authorized","payment_captured",...(status==="refunded"?["refund_completed"]:[])]:status==="failed"?["payment_cancelled"]:[];
    if(kinds.length)await env.DB.batch(kinds.map(kind=>env.DB.prepare("INSERT OR IGNORE INTO sandbox_events(order_id,provider,reference,kind) VALUES(?,'stripe',?,?)").bind(row.order_id,captureId??id,kind)));
  }
  await observed(env.DB,row.order_id,seq);
  return json({ orderId: row.order_id, amount: row.amount, currency: row.currency, status, testMode: true, sessionId: id, captureId });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if ((!env.SANDBOX_PROVIDER && !env.STRIPE_SECRET_KEY?.startsWith("sk_test_")) || !env.MARKETPLACE_ORIGIN || !env.DB) return json({ error: "Test payments are not configured" }, 503);
    const path = new URL(request.url).pathname;
    try {
      if (path === "/checkout" && request.method === "POST") return await checkout(request, env);
      if(env.SANDBOX_PROVIDER){
        const prefix="/payments/sandbox_"+env.SANDBOX_PROVIDER+"_";
        if(request.method!=="GET"||!path.startsWith(prefix)||!uuid.test(path.slice(prefix.length)))return json({error:"Not found"},404);
        const row=await env.DB.prepare("SELECT * FROM checkout_sessions WHERE order_id=? AND adapter=?").bind(path.slice(prefix.length),env.SANDBOX_PROVIDER).first<PaymentRow>();
        if(!row)return json({error:"Not found"},404);
        const seq=await watermark(env.DB,row.order_id);
        const result=await nativeCheckout(env,{orderId:row.order_id,customerId:row.customer_id,amount:row.amount,currency:row.currency,returnUrl:row.return_url},"status");
        await observed(env.DB,row.order_id,seq);
        return json(result);
      }
      const lookup = path.match(/^\/receipts\/([^/]+)$/);
      if (lookup && uuid.test(lookup[1]) && request.method === "GET") return await receipt(lookup[1], env);
      const match = path.match(/^\/payments\/([^/]+)$/);
      if (match && request.method === "GET") return await payment(match[1], env);
      return json({ error: "Not found" }, 404);
    } catch {
      return json({ error: "Test payment provider unavailable" }, 503);
    }
  },
} satisfies ExportedHandler<Env>;
