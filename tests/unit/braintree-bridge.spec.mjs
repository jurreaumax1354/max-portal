import test from "node:test";
import assert from "node:assert/strict";
import { sandboxBridge } from "../../apps/customer-payments/src/braintree-bridge.mjs";
test("synthetic private SDK projection pins sandbox, minimizes fields and rejects wrong account", async () => {
  const sale = {
    id: "tx",
    merchantAccountId: "shop",
    type: "sale",
    currencyIsoCode: "USD",
    status: "authorized",
    customer: { name: "hidden" },
  };
  const sdk = {
    Environment: { Sandbox: "sandbox" },
    BraintreeGateway: class {
      constructor(config) {
        assert.equal(config.environment, "sandbox");
      }
      transaction = {
        find: async () => sale,
        submitForSettlement: async () => ({
          transaction: { ...sale, status: "submitted_for_settlement" },
        }),
      };
      webhookNotification = { parse: async () => ({ transaction: sale }) };
    },
  };
  const bridge = sandboxBridge(sdk, {
    merchantAccountId: "shop",
    merchantId: "merchant",
    publicKey: "test",
    privateKey: "test",
  });
  const call = (op) =>
    bridge.fetch(
      new Request("https://braintree.internal/sandbox/" + op, {
        method: "POST",
        body: JSON.stringify("tx"),
      }),
    );
  assert.equal((await call("unsupported")).status, 403);
  assert.equal(
    (await (await call("submitForSettlement")).json()).value.transaction.status,
    "submitted_for_settlement",
  );
  assert.equal((await (await call("find")).json()).value.customer, undefined);
  sale.merchantAccountId = "other";
  assert.equal((await call("parse")).status, 502);
  assert.equal((await call("find")).status, 502);
});
