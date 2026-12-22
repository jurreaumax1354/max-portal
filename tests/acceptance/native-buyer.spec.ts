import { applyD1Migrations, env } from "cloudflare:test";
import { it, expect, vi, beforeAll, afterEach } from "vitest";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import payments from "../../apps/customer-payments/src/index";
import report from "../../apps/customer-payments/src/report";
import hook from "../../apps/customer-payments/src/provider-hook";
import { nativeCheckout } from "../../apps/customer-payments/src/native";
const { DB, TEST_PAYMENT_MIGRATIONS } = env as unknown as {
  DB: D1Database;
  TEST_PAYMENT_MIGRATIONS: D1Migration[];
};
beforeAll(() => applyD1Migrations(DB, TEST_PAYMENT_MIGRATIONS));
afterEach(() => vi.unstubAllGlobals());
for (const provider of ["square", "paypal", "braintree"] as const) {
  it(
    "SYNTHETIC " +
      provider +
      " buyer handoff, server recheck, retry and refund",
    async () => {
      const orderId = crypto.randomUUID(),
        origin = "https://market.test";
      const order = {
        orderId,
        customerId: "customer:" + "a".repeat(64),
        title: "Fixture",
        amount: 1234,
        currency: "USD",
        returnUrl: origin + "/account?order=" + orderId,
      };
      let captured = 0,
        refunded = false,
        bad = false,
        approved = false;
      const amount = { value: "12.34", currency_code: "USD" };
      const sale = {
        id: "sale",
        type: "sale",
        orderId,
        merchantAccountId: "shop",
        currencyIsoCode: "USD",
        amount: "12.34",
      };
      const credit = {
        ...sale,
        type: "credit",
        refundedTransactionId: "sale",
        id: "credit",
        status: "settled",
      };
      const gateway = {
        async fetch(url: string, init: RequestInit) {
          const operation = url.split("/").at(-1),
            arg = JSON.parse(String(init.body));
          if (operation === "submitForSettlement") captured++;
          if (operation === "refund") refunded = true;
          const transaction = {
            ...sale,
            amount: bad ? "5.00" : "12.34",
            status: captured ? "settled" : "authorized",
            refundIds: refunded ? ["credit"] : [],
          };
          const value =
            operation === "clientToken"
              ? "test-only"
              : operation === "find"
                ? arg === "credit"
                  ? credit
                  : transaction
                : operation === "refund"
                  ? { transaction: credit }
                  : { transaction };
          return Response.json({ environment: "sandbox", value });
        },
      };
      vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
        const data = init.body ? JSON.parse(String(init.body)) : null;
        if (provider === "square") {
          const amount_money = { currency: "USD", amount: bad ? 999 : 1234 };
          if (url.endsWith("/complete")) captured++;
          if (url.endsWith("/refunds")) {
            refunded = true;
            return Response.json({
              refund: {
                payment_id: "sq",
                location_id: "shop",
                amount_money,
                id: "refund",
                status: "COMPLETED",
              },
            });
          }
          if (data?.source_id)
            expect(data).toMatchObject({
              location_id: "shop",
              reference_id: orderId,
              autocomplete: false,
              source_id: "nonce-test",
              amount_money,
            });
          return Response.json({
            payment: {
              id: "sq",
              reference_id: orderId,
              location_id: "shop",
              status: captured ? "COMPLETED" : "APPROVED",
              amount_money,
              refunded_money: refunded ? amount_money : null,
            },
          });
        }
        if (url.endsWith("/capture") || url.endsWith("/refund")) {
          const capture = url.endsWith("/capture");
          if (capture) captured++;
          else refunded = true;
          return Response.json({
            amount,
            status: "COMPLETED",
            id: capture ? "cap" : "rf",
            links: [
              {
                rel: "up",
                href:
                  "https://api-m.sandbox.paypal.com/v2/payments/" +
                  (capture ? "authorizations/auth" : "captures/cap"),
              },
            ],
          });
        }
        if (data?.intent)
          expect(data.application_context.return_url).toBe(order.returnUrl);
        const p = captured
          ? {
              captures: [
                {
                  id: "cap",
                  amount,
                  status: refunded ? "REFUNDED" : "COMPLETED",
                },
              ],
            }
          : url.endsWith("/authorize")
            ? { authorizations: [{ id: "auth", amount, status: "CREATED" }] }
            : {};
        return Response.json({
          id: "pp",
          links: [
            {
              rel: "approve",
              href: "https://www.sandbox.paypal.com/checkoutnow?token=pp",
            },
          ],
          status: approved ? "APPROVED" : "CREATED",
          purchase_units: [
            {
              custom_id: bad ? "wrong" : orderId,
              reference_id: orderId,
              payee: { merchant_id: "shop" },
              amount,
              payments: p,
            },
          ],
        });
      });
      const config = {
        DB,
        STRIPE_SECRET_KEY: "",
        MARKETPLACE_ORIGIN: origin,
        SANDBOX_PROVIDER: provider,
        SANDBOX_MERCHANT: "shop",
        SANDBOX_ACCESS_TOKEN: "fixture",
        SQUARE_APP_ID: "sandbox-test",
        BRAINTREE_SANDBOX: gateway as unknown as Fetcher,
      };
      const start = (change = {}) =>
        payments.fetch(
          new Request("https://payments.internal/checkout", {
            method: "POST",
            headers: { "Idempotency-Key": orderId },
            body: JSON.stringify({ ...order, ...change }),
          }),
          config,
        );
      const session = await (await start()).json<any>();
      expect(session.id).toBe("sandbox_" + provider + "_" + orderId);
      if (provider === "paypal") {
        expect(session.url).toMatch(/^https:\/\/www.sandbox.paypal.com/);
        expect((await start({ step: "confirm" })).status).toBe(503);
        approved = true;
      } else expect(session.handoff.provider).toBe(provider);
      const confirm = () => start({ step: "confirm", nonce: "nonce-test" });
      expect((await confirm()).status).toBe(200);
      await confirm();
      expect(captured).toBe(1);
      const get = () =>
        payments.fetch(
          new Request("https://payments.internal/payments/" + session.id),
          config,
        );
      bad = true;
      expect((await get()).status).toBe(503);
      bad = false;
      expect(await (await get()).json()).toMatchObject({
        status: "paid",
        orderId,
      });
      expect((await start({ amount: 4 })).status).toBe(503);
      await nativeCheckout(config, order, "refund");
      await expect(nativeCheckout(config, order, "refund")).rejects.toThrow();
      expect(await (await get()).json()).toMatchObject({ status: "refunded" });
      const result = await report.fetch(
        new Request("https://payments.internal/report/" + orderId),
        { DB, ENVIRONMENT: "staging" },
      );
      const body = await result.json<any>();
      expect(body.missing).toEqual([]);
      expect(body.settlement).toBe("unverified");
      expect(body.events.map((x: any) => x.kind)).toContain("refund_completed");
      expect(JSON.stringify(body)).not.toContain("nonce-test");
      await expect(
        DB.prepare("DELETE FROM sandbox_events WHERE order_id=?")
          .bind(orderId)
          .run(),
      ).rejects.toThrow();
    },
  );
}
it("denies invalid notification signatures on isolated hook", async () => {
  const url = "https://hook.test/notice";
  for (const PROVIDER of ["stripe", "braintree", "square", "paypal"]) {
    const response = await hook.fetch(
      new Request(url, { method: "POST", body: "{}" }),
      {
        DB,
        ENVIRONMENT: "staging",
        WEBHOOK_URL: url,
        PROVIDER,
        WEBHOOK_SECRET: "whsec_fixture",
      },
    );
    expect([403, 503]).toContain(response.status);
  }
});
