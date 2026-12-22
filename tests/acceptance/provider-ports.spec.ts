import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, it, expect } from "vitest";
import {
  reserveSandbox,
  sandboxAction,
  type SandboxPort,
  type Provider,
} from "../../apps/customer-payments/src/sandbox";
import { acceptSandboxNotice } from "../../apps/customer-payments/src/notifications";
const { DB, TEST_PAYMENT_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_PAYMENT_MIGRATIONS: D1Migration[];
};
beforeAll(() => applyD1Migrations(DB, TEST_PAYMENT_MIGRATIONS));
const reserve = (order_id: string, provider: Provider) =>
  reserveSandbox(DB, provider, {
    order_id,
    customer_id: "synthetic",
    amount: 1234,
    currency: "USD",
  });
function fixture(provider: Provider, orderId: string) {
  const calls: string[] = [];
  const port: SandboxPort = {
    provider,
    environment: "sandbox",
    execute: async (cmd, key, a) => {
      calls.push(cmd.path);
      expect(key).toBe(orderId + ":" + a);
      if (a === "create")
        expect(JSON.stringify(cmd.body)).toMatch(/1234|12.34/);
      return {
        provider,
        sandbox: true,
        orderId,
        customerId: "synthetic",
        amount: 1234,
        currency: "USD",
        ref: "ref_" + orderId,
        state:
          a === "create"
            ? provider === "square" || provider === "braintree"
              ? "authorized"
              : "pending"
            : a === "authorize"
              ? "authorized"
              : a === "refund"
                ? "refunded"
                : a === "cancel"
                  ? "failed"
                  : "paid",
      };
    },
  };
  return { port, calls };
}
it.each(["stripe", "square", "paypal", "braintree"] as const)(
  "synthetic %s dispatch, duplicate capture, full refund and abandoned authorization",
  async (provider) => {
    for (const stop of [true, false]) {
      const id = crypto.randomUUID();
      await reserve(id, provider);
      const { port, calls } = fixture(provider, id);
      const first = await sandboxAction(DB, port, id, "create", "synthetic");
      expect(calls[0]).toBe(
        {
          stripe: "payment_intents",
          paypal: "v2/checkout/orders",
          square: "v2/payments",
          braintree: "transaction.sale",
        }[provider],
      );
      if (first.status === "pending")
        await sandboxAction(DB, port, id, "authorize", "synthetic");
      if (stop) {
        expect((await sandboxAction(DB, port, id, "cancel")).status).toBe(
          "failed",
        );
        continue;
      }
      await sandboxAction(DB, port, id, "capture");
      const n = calls.length;
      await expect(sandboxAction(DB, port, id, "capture")).rejects.toThrow();
      expect(calls.length).toBe(n);
      expect((await sandboxAction(DB, port, id, "status")).status).toBe("paid");
      expect((await sandboxAction(DB, port, id, "refund")).status).toBe(
        "refunded",
      );
      expect(
        (
          await DB.prepare(
            "SELECT kind FROM sandbox_events WHERE order_id=? ORDER BY seq",
          )
            .bind(id)
            .all()
        ).results.map((r) => r.kind),
      ).toEqual([
        "payment_session_created",
        "payment_authorized",
        "buyer_authorization_completed",
        "payment_captured",
        "refund_initiated",
        "refund_completed",
      ]);
    }
  },
);
it("quarantines mismatched capture and recovers by lookup, without another dispatch", async () => {
  const id = crypto.randomUUID();
  await reserve(id, "square");
  await expect(reserve(id, "paypal")).rejects.toThrow();
  const { port, calls } = fixture("square", id);
  await sandboxAction(DB, port, id, "create", "fixture");
  await expect(
    sandboxAction(
      DB,
      {
        ...port,
        execute: async (...args) => ({
          ...(await port.execute(...args)),
          amount: 10,
        }),
      },
      id,
      "capture",
    ),
  ).rejects.toThrow();
  await expect(sandboxAction(DB, port, id, "capture")).rejects.toThrow();
  await sandboxAction(DB, port, id, "status");
  expect(calls.filter((c) => c.endsWith("/complete"))).toHaveLength(1);
  expect((await sandboxAction(DB, port, id, "refund")).status).toBe("refunded");
});
it("Square validates exact callback URL and bytes; duplicated and delayed events only signal lookup", async () => {
  const id = crypto.randomUUID(),
    secret = crypto.randomUUID();
  const v = {
    provider: "square" as const,
    notificationUrl: "https://synthetic.invalid/notify",
    secret,
  };
  const raw = JSON.stringify({
    event_id: "test-event",
    data: { id: "ref_" + id },
  });
  const encode = (s: string) => new TextEncoder().encode(s);
  const key = await crypto.subtle.importKey(
    "raw",
    encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = btoa(
    String.fromCharCode(
      ...new Uint8Array(
        await crypto.subtle.sign("HMAC", key, encode(v.notificationUrl + raw)),
      ),
    ),
  );
  const notify = (body = raw) =>
    acceptSandboxNotice(
      DB,
      new Request(v.notificationUrl, {
        method: "POST",
        body,
        headers: { "x-square-hmacsha256-signature": mac },
      }),
      v,
    );
  expect(await notify()).toBe("unmatched");
  await reserve(id, "square");
  await sandboxAction(DB, fixture("square", id).port, id, "create", "fixture");
  expect(await notify(raw + " ")).toBe("invalid");
  expect(await notify()).toBe("reconcile");
  expect(await notify()).toBe("duplicate");
});
it("requires native PayPal verification and Braintree parsing", async () => {
  const request = () =>
    new Request("https://test.invalid", { method: "POST", body: "{}" });
  expect(
    await acceptSandboxNotice(DB, request(), {
      provider: "paypal",
      verifySandbox: async () => "FAILURE",
      webhookId: "synthetic",
    }),
  ).toBe("invalid");
  expect(
    await acceptSandboxNotice(DB, request(), {
      provider: "braintree",
      parseSandbox: async () => {
        throw Error();
      },
    }),
  ).toBe("invalid");
});

import {
  restSandbox,
  braintreeSandbox,
  matchSandboxSettlement,
} from "../../apps/customer-payments/src/sandbox";
it.each(["stripe", "paypal", "square", "braintree"] as const)(
  "pins %s sandbox transport and rejects settlement discrepancy or replay",
  async (provider) => {
    const id = crypto.randomUUID();
    await reserve(id, provider);
    const { port } = fixture(provider, id);
    const project = async () =>
      port.execute(
        { path: "test", body: { amount: 1234 } },
        id + ":create",
        "create",
      );
    const ref = "ref_" + id;
    const fake = async () => ({ id: ref });
    const adapter =
      provider === "braintree"
        ? braintreeSandbox(
            {
              environment: "sandbox",
              transaction: {
                sale: fake,
                find: fake,
                submitForSettlement: fake,
                void: fake,
                refund: fake,
              },
            },
            project,
          )
        : restSandbox(
            provider,
            "sk_test_fixture",
            project,
            async (url, init) => {
              expect(new URL(String(url)).host).toBe(
                {
                  stripe: "api.stripe.com",
                  square: "connect.squareupsandbox.com",
                  paypal: "api-m.sandbox.paypal.com",
                }[provider],
              );
              expect(init?.redirect).toBe("error");
              return Response.json({ livemode: false });
            },
          );
    await sandboxAction(DB, adapter, id, "create", "fixture");
    if (provider === "paypal" || provider === "stripe")
      await sandboxAction(DB, port, id, "authorize", "fixture");
    await sandboxAction(DB, port, id, "capture");
    const s = {
      provider,
      reference: ref,
      order: id,
      amount: 1234,
      fee: 4,
      net: 1230,
      currency: "USD",
    };
    expect(await matchSandboxSettlement(DB, { ...s, net: 10 })).toBe(false);
    expect(await matchSandboxSettlement(DB, s)).toBe(true);
    expect(await matchSandboxSettlement(DB, s)).toBe(false);
  },
);

import {
  paypalNotifications,
  braintreeNotifications,
} from "../../apps/customer-payments/src/notifications";
it("ignores unverified PayPal and Braintree messages, deduplicates verified SDK signals", async () => {
  for (const provider of ["paypal", "braintree"] as const) {
    const id = crypto.randomUUID();
    await reserve(id, provider);
    await sandboxAction(
      DB,
      fixture(provider, id).port,
      id,
      "create",
      "synthetic",
    );
    let ok = false;
    const ref = "ref_" + id;
    const verification =
      provider === "paypal"
        ? paypalNotifications("sandbox", "synthetic", async (url) => {
            expect(String(url)).toBe(
              "https://api-m.sandbox.paypal.com/v1/notifications/verify-webhook-signature",
            );
            return Response.json({
              verification_status: ok ? "SUCCESS" : "FAILURE",
            });
          })
        : braintreeNotifications({
            environment: "sandbox",
            webhookNotification: {
              parse: async () => {
                if (!ok) throw Error("unverified");
                return { transaction: { id: ref } };
              },
            },
          });
    const send = () =>
      acceptSandboxNotice(
        DB,
        new Request("https://synthetic.invalid/", {
          method: "POST",
          headers: Object.fromEntries(
            [
              "auth-algo",
              "cert-url",
              "transmission-id",
              "transmission-sig",
              "transmission-time",
            ].map((k) => ["paypal-" + k, "synthetic"]),
          ),
          body:
            provider === "paypal"
              ? JSON.stringify({ id: "synthetic", resource: { id: ref } })
              : "bt_signature=test&bt_payload=fixture",
        }),
        verification,
      );
    expect(await send()).toBe("invalid");
    ok = true;
    expect(await send()).toBe("reconcile");
    expect(await send()).toBe("duplicate");
  }
});

for (const provider of ["stripe", "square", "paypal", "braintree"] as const) {
  async function authorizedOrder() {
    const id = crypto.randomUUID();
    await reserve(id, provider);
    const { port } = fixture(provider, id);
    const first = await sandboxAction(DB, port, id, "create", "synthetic");
    if (first.status === "pending")
      await sandboxAction(DB, port, id, "authorize", "synthetic");
    return { port, id };
  }

  it(`synthetic ${provider}: a late capture cannot override a reconciled decline`, async () => {
    const { port, id } = await authorizedOrder();
    const declined: SandboxPort = {
      ...port,
      execute: async (...args) => ({ ...(await port.execute(...args)), state: "failed" }),
    };
    const delayed: SandboxPort = {
      ...port,
      async execute(...args) {
        const reply = await port.execute(...args);
        await sandboxAction(DB, declined, id, "status");
        return reply;
      },
    };
    await expect(sandboxAction(DB, delayed, id, "capture")).rejects.toThrow("Concurrent");
    await expect(sandboxAction(DB, port, id, "refund")).rejects.toThrow();
    const events = await DB.prepare(
      "SELECT kind FROM sandbox_events WHERE order_id=? AND kind IN ('payment_captured','payment_failed')",
    ).bind(id).all();
    expect(events.results).toEqual([{ kind: "payment_failed" }]);
  });

  it(`synthetic ${provider}: timeout requires lookup, never redispatch`, async () => {
    const { port, id } = await authorizedOrder();
    let attempts = 0;
    const unavailable = {
      ...port,
      async execute(): Promise<never> {
        attempts++;
        throw new DOMException("Provider timeout", "TimeoutError");
      },
    };
    await expect(sandboxAction(DB, unavailable, id, "capture")).rejects.toThrow("timeout");
    await expect(sandboxAction(DB, unavailable, id, "capture")).rejects.toThrow();
    expect(attempts).toBe(1);
    expect((await sandboxAction(DB, port, id, "status")).status).toBe("paid");
    expect((await sandboxAction(DB, port, id, "refund")).status).toBe("refunded");
  });
}

it("rejects malformed sandbox authorizations before dispatch", () => {
  const project = async (): Promise<never> => { throw Error("Unexpected projection"); };
  for (const provider of ["stripe", "paypal", "square"] as const)
    expect(() => restSandbox(provider, " ", project)).toThrow("authorization");
  expect(() => restSandbox("stripe", "synthetic", project)).toThrow("authorization");
  const port = fixture("braintree", "invalid").port;
  return expect(sandboxAction(DB, { ...port, environment: "live" } as unknown as SandboxPort,
    "invalid", "create")).rejects.toThrow("Sandbox only");
});
