import { signed } from "./sandbox-webhook";
import type { Provider } from "./sandbox";

type Notice = { id: string; ref: string };
type Verification =
  | { provider: "stripe"; secret: string }
  | { provider: "square"; secret: string; notificationUrl: string }
  | {
      provider: "paypal";
      webhookId: string;
      verifySandbox: (
        headers: Headers,
        webhookId: string,
        event: unknown,
      ) => Promise<"SUCCESS" | "FAILURE">;
    }
  | {
      provider: "braintree";
      parseSandbox: (signature: string, payload: string) => Promise<Notice>;
    };
const encoder = new TextEncoder();
async function authenticate(
  request: Request,
  v: Verification,
): Promise<Notice | undefined> {
  if (request.method !== "POST") return;
  if (v.provider === "stripe") {
    if (!v.secret.startsWith("whsec_")) return;
    const verified = await signed(request, v.secret);
    const event = verified?.event as {
      id: string;
      livemode: boolean;
      data: { object: { id: string } };
    };
    if (event?.livemode === false)
      return { id: event.id, ref: event.data.object.id };
    return;
  }
  const reader = request.body?.getReader();
  if (!reader) return;
  const data = new Uint8Array(256 * 1024);
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.length > data.length) {
      await reader.cancel();
      return;
    }
    data.set(value, size);
    size += value.length;
  }
  const raw = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    data.subarray(0, size),
  );
  if (v.provider === "braintree") {
    const params = new URLSearchParams(raw);
    const sig = params.get("bt_signature"),
      payload = params.get("bt_payload");
    if (sig && payload) return v.parseSandbox(sig, payload);
    return;
  }
  const event = JSON.parse(raw);
  if (v.provider === "paypal") {
    if (
      !v.webhookId ||
      ![
        "auth-algo",
        "cert-url",
        "transmission-id",
        "transmission-sig",
        "transmission-time",
      ].every((k) => request.headers.get("paypal-" + k))
    )
      return;
    if (
      (await v.verifySandbox(request.headers, v.webhookId, event)) === "SUCCESS"
    )
      return { id: event.id, ref: event.resource.id };
    return;
  }
  if (
    v.provider === "square" &&
    v.secret &&
    v.notificationUrl.startsWith("https://") &&
    v.notificationUrl === request.url
  ) {
    const signature = Uint8Array.from(
      atob(request.headers.get("x-square-hmacsha256-signature") ?? ""),
      (c) => c.charCodeAt(0),
    );
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(v.secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    if (
      await crypto.subtle.verify(
        "HMAC",
        key,
        signature,
        encoder.encode(v.notificationUrl + raw),
      )
    )
      return { id: event.event_id, ref: event.data.id };
  }
}

// Only a signal for server-side reconciliation. Never grant access from a webhook.
export async function acceptSandboxNotice(
  db: D1Database,
  req: Request,
  verification: Verification,
) {
  let event;
  try {
    event = await authenticate(req, verification);
  } catch {
    return "invalid";
  }
  if (
    !event ||
    ![event.id, event.ref].every(
      (s) => typeof s === "string" && /^[A-Za-z0-9_-]{1,192}$/.test(s),
    )
  )
    return "invalid";
  const provider: Provider = verification.provider;
  const links = await db
    .prepare(
      `SELECT order_id FROM sandbox_actions WHERE provider=? AND reference=? AND outcome IS NOT NULL
 UNION SELECT order_id FROM checkout_sessions WHERE ?='stripe' AND session_id=?
 UNION SELECT order_id FROM sandbox_events WHERE provider=? AND reference=? AND kind IN ('payment_authorized','payment_captured','refund_completed')`,
    )
    .bind(provider, event.ref, provider, event.ref, provider, event.ref)
    .all<{ order_id: string }>();
  if (links.results.length !== 1) return "unmatched";
  const result = await db
    .prepare(
      "INSERT OR IGNORE INTO sandbox_notifications(provider,event_id,order_id,reference) VALUES(?,?,?,?)",
    )
    .bind(provider, event.id, links.results[0].order_id, event.ref)
    .run();
  return result.meta.changes ? "reconcile" : "duplicate";
}

// Verification is delegated only to the sandbox provider, never to a URL in the message.
export function paypalNotifications(
  webhookId: string,
  accessToken: string,
  send: typeof fetch = fetch,
): Verification {
  if (!webhookId || !accessToken) throw Error("Sandbox verifier unavailable");
  return {
    provider: "paypal",
    webhookId,
    async verifySandbox(h, id, event) {
      const response = await send(
        "https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
          headers: {
            Authorization: "Bearer " + accessToken,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            auth_algo: h.get("paypal-auth-algo"),
            cert_url: h.get("paypal-cert-url"),
            transmission_id: h.get("paypal-transmission-id"),
            transmission_sig: h.get("paypal-transmission-sig"),
            transmission_time: h.get("paypal-transmission-time"),
            webhook_id: id,
            webhook_event: event,
          }),
        },
      );
      return response.ok &&
        (await response.json<{ verification_status: string }>())
          .verification_status === "SUCCESS"
        ? "SUCCESS"
        : "FAILURE";
    },
  };
}
export function braintreeNotifications(sdk: {
  environment: "sandbox";
  webhookNotification: {
    parse: (
      signature: string,
      payload: string,
    ) => Promise<{ transaction?: { id: string } }>;
  };
}): Verification {
  if (sdk.environment !== "sandbox")
    throw Error("Sandbox verifier unavailable");
  return {
    provider: "braintree",
    async parseSandbox(signature, payload) {
      const notice = await sdk.webhookNotification.parse(signature, payload);
      if (!notice.transaction) throw Error("Transaction notification required");
      const digest = await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(payload),
      );
      return {
        ref: notice.transaction.id,
        id: Array.from(new Uint8Array(digest), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join(""),
      };
    },
  };
}
