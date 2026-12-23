import {
  acceptSandboxNotice,
  paypalNotifications,
  braintreeNotifications,
} from "./notifications";
interface HookEnv {
  ENVIRONMENT: string;
  DB: D1Database;
  PROVIDER: string;
  WEBHOOK_URL: string;
  WEBHOOK_SECRET?: string;
  PAYPAL_WEBHOOK_ID?: string;
  SANDBOX_ACCESS_TOKEN?: string;
  BRAINTREE_SANDBOX?: Fetcher;
}
// Isolated, single-provider entry point. A verified signal only requests a fresh server read.
function verifier(e: HookEnv): Parameters<typeof acceptSandboxNotice>[2] {
  switch (e.PROVIDER) {
    case "paypal":
      return paypalNotifications(
        e.PAYPAL_WEBHOOK_ID ?? "",
        e.SANDBOX_ACCESS_TOKEN ?? "",
      );
    case "stripe":
      return { provider: "stripe", secret: e.WEBHOOK_SECRET ?? "" };
    case "square":
      return {
        provider: "square",
        secret: e.WEBHOOK_SECRET ?? "",
        notificationUrl: e.WEBHOOK_URL,
      };
    case "braintree":
      return braintreeNotifications({
        environment: "sandbox",
        webhookNotification: {
          async parse(signature, payload) {
            const res = await e.BRAINTREE_SANDBOX?.fetch(
              "https://braintree.internal/sandbox/parse",
              {
                method: "POST",
                redirect: "error",
                body: JSON.stringify({ signature, payload }),
                signal: AbortSignal.timeout(8000),
              },
            );
            if (!res?.ok) throw Error();
            const r = await res.json<{
              environment: string;
              value: { transaction: { id: string } };
            }>();
            if (r.environment !== "sandbox") throw Error();
            return r.value;
          },
        },
      });
    default:
      throw Error();
  }
}
export default {
  async fetch(req: Request, e: HookEnv) {
    if (
      e.ENVIRONMENT !== "staging" ||
      req.url !== e.WEBHOOK_URL ||
      !req.url.startsWith("https://")
    )
      return new Response(null, { status: 403 });
    try {
      const outcome = await acceptSandboxNotice(e.DB, req, verifier(e));
      return new Response(null, {
        status:
          outcome === "invalid"
            ? 403
            : outcome === "unmatched"
              ? 409
              : outcome === "duplicate"
                ? 204
                : 202,
      });
    } catch {
      return new Response(null, { status: 503 });
    }
  },
} satisfies ExportedHandler<HookEnv>;
