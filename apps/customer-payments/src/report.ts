// Private, read-only service entry point. Never mount on the customer Worker.
export default {
  async fetch(request: Request, env: { DB: D1Database; ENVIRONMENT: string }) {
    const match = request.url.match(
      /^https:\/\/payments.internal\/report\/([a-zA-Z0-9_-]{1,96})$/,
    );
    if (
      !match ||
      request.method !== "GET" ||
      env.ENVIRONMENT !== "staging" ||
      request.headers.has("Authorization") ||
      request.headers.has("Cookie")
    )
      return new Response(null, { status: 403 });
    const order = match[1];
    const [session, events, notifications, claims] = await env.DB.batch([
      env.DB.prepare(
        "SELECT adapter,amount,currency,session_id FROM checkout_sessions WHERE order_id=?",
      ).bind(order),
      env.DB.prepare(
        "SELECT seq,provider,reference,kind,recorded,environment FROM sandbox_events WHERE order_id=? ORDER BY seq LIMIT 100",
      ).bind(order),
      env.DB.prepare(
        "SELECT processing,COUNT(*) n FROM sandbox_notifications WHERE order_id=? GROUP BY processing",
      ).bind(order),
      env.DB.prepare(
        "SELECT action,outcome FROM sandbox_actions WHERE order_id=? ORDER BY rowid",
      ).bind(order),
    ]);
    if (session.results.length !== 1)
      return new Response(null, { status: 404 });
    const kinds = new Set(
      events.results.map((e) => (e as { kind: string }).kind),
    );
    const missing = [];
    if (!kinds.has("payment_session_created"))
      missing.push("payment_session_created");
    if (kinds.has("refund_completed") && !kinds.has("payment_captured"))
      missing.push("payment_captured");
    if (kinds.has("payment_captured") && !kinds.has("payment_authorized"))
      missing.push("payment_authorized");
    if (kinds.has("refund_initiated") && !kinds.has("refund_completed"))
      missing.push("refund_completed");
    if (kinds.has("settlement_reported") && !kinds.has("settlement_reconciled"))
      missing.push("settlement_reconciled");
    if (
      claims.results.some(
        (c) => (c as { outcome: string | null }).outcome === null,
      )
    )
      missing.push("provider_disposition");
    if (
      notifications.results.some(
        (n) => (n as { processing: string }).processing !== "observed",
      )
    )
      missing.push("notification_lookup");
    return Response.json(
      {
        order,
        environment: "sandbox",
        session: session.results[0],
        events: events.results.map((e) => {
          const event = e as { kind: string };
          return {
            ...event,
            verification: event.kind.startsWith("settlement_")
              ? "SYNTHETIC"
              : "sandbox-ledger",
          };
        }),
        notifications: notifications.results,
        claims: claims.results,
        missing,
        settlement: "unverified",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  },
} satisfies ExportedHandler<{ DB: D1Database; ENVIRONMENT: string }>;
