import {
  braintreeSandbox,
  restSandbox,
  reserveSandbox,
  sandboxAction,
  type Action,
  type Receipt,
  type Provider,
} from "./sandbox";

type Native = Exclude<Provider, "stripe">;
type Order = {
  orderId: string;
  customerId: string;
  amount: number;
  currency: string;
  returnUrl: string;
};
export interface NativeConfig {
  DB: D1Database;
  MARKETPLACE_ORIGIN: string;
  SANDBOX_PROVIDER?: Native;
  SANDBOX_MERCHANT?: string;
  SANDBOX_ACCESS_TOKEN?: string;
  SQUARE_APP_ID?: string;
  // A sandbox-only SDK service, never an arbitrary browser-selected gateway.
  BRAINTREE_SANDBOX?: Fetcher;
}
type Data = Record<string, unknown>;
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("Unverified sandbox response");
}
function object(x: unknown): Data {
  check(x && typeof x === "object" && !Array.isArray(x));
  return x as Data;
}
function one(x: unknown) {
  check(Array.isArray(x) && x.length === 1);
  return object(x[0]);
}
function id(x: unknown) {
  check(typeof x === "string" && /^[A-Za-z0-9_-]{1,192}$/.test(x));
  return x;
}
function money(x: unknown, o: Order) {
  const m = object(x);
  check(
    m.currency_code === o.currency && m.value === (o.amount / 100).toFixed(2),
  );
}
function cents(x: unknown, o: Order) {
  const m = object(x);
  check(m.currency === o.currency && m.amount === o.amount);
}
type State = Receipt["state"];
type Link = { reference: string; outcome: State | null; action: Action };
export function project(
  provider: Native,
  raw: unknown,
  action: Action,
  o: Order,
  merchant: string,
  links: Link[],
): Receipt {
  const data = object(raw ?? (action === "cancel" ? {} : null)),
    create = links.find((l) => l.action === "create")?.reference;
  const current = links.at(-1)?.reference;
  let ref: string, nextRef: string | undefined, state: State;
  if (provider === "square") {
    if (action === "refund") {
      const r = object(data.refund);
      check(r.payment_id === current && r.location_id === merchant);
      cents(r.amount_money, o);
      ref = id(current);
      nextRef = id(r.id);
      check(["COMPLETED", "PENDING"].includes(String(r.status)));
      state = r.status === "COMPLETED" ? "refunded" : "refund_pending";
    } else {
      const p = object(data.payment);
      ref = id(p.id);
      check(
        p.location_id === merchant &&
          p.reference_id === o.orderId &&
          (!create || create === ref),
      );
      cents(p.amount_money, o);
      if (p.refunded_money && object(p.refunded_money).amount !== 0) {
        cents(p.refunded_money, o);
        state = "refunded";
      } else if (p.status === "COMPLETED") state = "paid";
      else if (p.status === "APPROVED") state = "authorized";
      else if (p.status === "FAILED" || p.status === "CANCELED")
        state = "failed";
      else {
        check(p.status === "PENDING");
        state = "pending";
      }
    }
  } else if (provider === "paypal") {
    if (action === "cancel" && raw === null) {
      check(current);
      return {
        provider,
        sandbox: true,
        orderId: o.orderId,
        customerId: o.customerId,
        amount: o.amount,
        currency: o.currency,
        ref: id(current),
        state: "failed",
      };
    }
    if (action === "capture" || action === "refund") {
      money(data.amount, o);
      ref = id(current);
      nextRef = id(data.id);
      const target = action === "capture" ? "authorizations" : "captures";
      check(
        Array.isArray(data.links) &&
          data.links.some(
            (l) =>
              l.rel === "up" &&
              l.href ===
                "https://api-m.sandbox.paypal.com/v2/payments/" +
                  target +
                  "/" +
                  ref,
          ),
      );
      check(data.status === "COMPLETED" || data.status === "PENDING");
      state =
        action === "capture"
          ? data.status === "COMPLETED"
            ? "paid"
            : "pending"
          : data.status === "COMPLETED"
            ? "refunded"
            : "refund_pending";
    } else {
      ref = id(data.id);
      check(!create || ref === create);
      const u = one(data.purchase_units);
      check(
        u.custom_id === o.orderId &&
          u.reference_id === o.orderId &&
          object(u.payee).merchant_id === merchant,
      );
      money(u.amount, o);
      const payments = u.payments ? object(u.payments) : {};
      if (payments.captures) {
        const capture = one(payments.captures);
        money(capture.amount, o);
        const known = links.find((l) => l.action === "capture");
        check(known && (!known.outcome || known.reference === capture.id));
        nextRef = id(capture.id);
        if (capture.status === "REFUNDED") state = "refunded";
        else if (capture.status === "COMPLETED") state = "paid";
        else {
          check(capture.status === "PENDING");
          state = "pending";
        }
      } else if (payments.authorizations) {
        const auth = one(payments.authorizations);
        money(auth.amount, o);
        nextRef = id(auth.id);
        state =
          auth.status === "CREATED"
            ? "authorized"
            : auth.status === "VOIDED"
              ? "failed"
              : "pending";
      } else {
        check(
          ["CREATED", "PAYER_ACTION_REQUIRED", "APPROVED", "VOIDED"].includes(
            String(data.status),
          ),
        );
        state = data.status === "VOIDED" ? "failed" : "pending";
      }
    }
  } else {
    const t = action === "status" ? data : object(data.transaction);
    check(
      t.merchantAccountId === merchant &&
        t.orderId === o.orderId &&
        t.amount === (o.amount / 100).toFixed(2) &&
        t.currencyIsoCode === o.currency,
    );
    ref = id(t.id);
    if (action === "refund") {
      check(t.refundedTransactionId === current && t.type === "credit");
      nextRef = ref;
      ref = id(current);
      state = t.status === "settled" ? "refunded" : "refund_pending";
    } else {
      check(t.type === "sale" && (!create || create === ref));
      if (Array.isArray(t.refundIds) && t.refundIds.length)
        state = "refund_pending";
      else if (t.status === "authorized") state = "authorized";
      else if (t.status === "settled") state = "paid";
      else if (
        [
          "voided",
          "processor_declined",
          "gateway_rejected",
          "failed",
          "settlement_declined",
        ].includes(String(t.status))
      )
        state = "failed";
      else {
        check(
          [
            "submitted_for_settlement",
            "settling",
            "settlement_pending",
          ].includes(String(t.status)),
        );
        state = "pending";
      }
    }
  }
  return {
    provider,
    sandbox: true,
    orderId: o.orderId,
    customerId: o.customerId,
    amount: o.amount,
    currency: o.currency,
    ref,
    nextRef,
    state,
  };
}

async function sdk(env: NativeConfig, method: string, value: unknown) {
  check(env.BRAINTREE_SANDBOX);
  const res = await env.BRAINTREE_SANDBOX.fetch(
    "https://braintree.internal/sandbox/" + method,
    {
      method: "POST",
      body: JSON.stringify(value),
      signal: AbortSignal.timeout(8000),
      redirect: "error",
    },
  );
  check(res.ok);
  const result = object(await res.json());
  check(result.environment === "sandbox");
  return result.value;
}
export function nativeReference(provider: Native, order: string) {
  return "sandbox_" + provider + "_" + order;
}
export async function nativeCheckout(
  env: NativeConfig,
  o: Order,
  step: "start" | "confirm" | "status" | "refund" | "cancel",
  nonce?: string,
) {
  const provider = env.SANDBOX_PROVIDER,
    merchant = env.SANDBOX_MERCHANT;
  check(
    provider &&
      merchant &&
      ["square", "braintree", "paypal"].includes(provider) &&
      o.currency === "USD",
  );
  const db = env.DB;
  if (step === "start")
    await reserveSandbox(db, provider, {
      order_id: o.orderId,
      customer_id: o.customerId,
      amount: o.amount,
      currency: o.currency,
    });
  const row = await db
    .prepare(
      "SELECT * FROM checkout_sessions WHERE order_id=? AND customer_id=? AND amount=? AND currency=? AND adapter=?",
    )
    .bind(o.orderId, o.customerId, o.amount, o.currency, provider)
    .first();
  check(row);
  const read = async () =>
    (
      await db
        .prepare(
          "SELECT * FROM sandbox_actions WHERE order_id=? ORDER BY rowid",
        )
        .bind(o.orderId)
        .all<Link>()
    ).results;
  const sessionId = nativeReference(provider, o.orderId);
  let approval: string | undefined;
  async function run(action: Action) {
    const links = await read();
    const decode = async (raw: unknown) => {
      if (provider === "paypal" && step === "confirm" && action === "status")
        check(object(raw).status === "APPROVED");
      if (provider === "braintree" && action === "status") {
        const sale = object(raw);
        if (Array.isArray(sale.refundIds) && sale.refundIds.length) {
          check(sale.refundIds.length === 1 && sale.id === links[0]?.reference);
          project("braintree", sale, "status", o, merchant!, links);
          const refund = object(await sdk(env, "find", id(sale.refundIds[0])));
          check(refund.id === sale.refundIds[0]);
          return project(
            "braintree",
            { transaction: refund },
            "refund",
            o,
            merchant!,
            [links[0]],
          );
        }
      }
      const r = project(provider!, raw, action, o, merchant!, links);
      if (provider === "paypal" && action === "create") {
        const links = object(raw).links;
        check(Array.isArray(links));
        const url = new URL(
          links.find((l) => l.rel === "approve" || l.rel === "payer-action")
            ?.href,
        );
        check(
          url.origin === "https://www.sandbox.paypal.com" &&
            !url.username &&
            !url.password &&
            url.searchParams.get("token") === r.ref,
        );
        approval = url.href;
      }
      return r;
    };
    const adapter =
      provider === "braintree"
        ? braintreeSandbox(
            {
              environment: "sandbox",
              transaction: {
                sale: (v) => sdk(env, "sale", v),
                find: (v) => sdk(env, "find", v),
                refund: (v) => sdk(env, "refund", v),
                void: (v) => sdk(env, "void", v),
                submitForSettlement: (v) => sdk(env, "submitForSettlement", v),
              },
            },
            decode,
          )
        : restSandbox(provider!, env.SANDBOX_ACCESS_TOKEN ?? "", decode);
    return sandboxAction(
      db,
      {
        ...adapter,
        execute(cmd, key, a) {
          if (provider === "paypal" && action === "create" && cmd.body) {
            cmd.body.application_context = {
              return_url: o.returnUrl,
              cancel_url: o.returnUrl,
            };
          }
          if (provider === "braintree" && action === "create" && cmd.body)
            cmd.body.merchantAccountId = merchant;
          if (provider === "square" && action === "create" && cmd.body)
            cmd.body.location_id = merchant;
          return adapter.execute(cmd, key, a);
        },
      },
      o.orderId,
      action,
      nonce,
    );
  }
  const links = await read();
  if (step === "start") {
    if (provider === "paypal") {
      if (!links.length) {
        await run("create");
        check(approval);
        await db
          .prepare(
            "UPDATE checkout_sessions SET session_url=? WHERE order_id=?",
          )
          .bind(approval, o.orderId)
          .run();
      }
      return {
        id: sessionId,
        testMode: true,
        url: approval ?? row.session_url,
      };
    }
    check(!links.length);
    const client =
      provider === "square"
        ? env.SQUARE_APP_ID
        : await sdk(env, "clientToken", merchant);
    check(typeof client === "string" && client.length > 0);
    return {
      id: sessionId,
      testMode: true,
      handoff: { provider, client, location: merchant },
    };
  }
  if (step === "confirm") {
    if (!links.length && provider !== "paypal") {
      check(nonce);
      await run("create");
    }
    if (provider === "paypal" && links.at(-1)?.action === "create") {
      const result = await run("status");
      check(result.status === "pending");
      await run("authorize");
    }
    if ((await read()).at(-1)?.outcome === "authorized") await run("capture");
    return { id: sessionId, testMode: true, submitted: true };
  }
  if (step === "refund" || step === "cancel") return run(step);
  const observed = links.length ? await run("status") : null;
  const status = observed?.status ?? "pending";
  // Re-read after status recovery. A provider response alone cannot override a
  // failed capture, an ambiguous refund or a previously observed reversal.
  const ledger = await read();
  if (
    status === "paid" &&
    (!ledger.some((l) => l.action === "capture" && l.outcome === "paid") ||
      (await db
        .prepare(
          "SELECT 1 FROM sandbox_events WHERE order_id=? AND kind='refund_completed'",
        )
        .bind(o.orderId)
        .first()))
  )
    throw Error("Missing capture");
  if (
    (ledger.at(-1)?.action === "refund" && status !== "refunded") ||
    status === "refund_pending"
  )
    throw Error("Refund requires review");
  if (
    status === "refunded" &&
    observed &&
    ledger.some((l) => l.action === "capture" && l.outcome === "paid")
  ) {
    await db
      .prepare(
        "INSERT OR IGNORE INTO sandbox_events(order_id,provider,reference,kind) VALUES(?,?,?,'refund_completed')",
      )
      .bind(o.orderId, provider, observed.reference)
      .run();
  }
  return {
    sessionId,
    orderId: o.orderId,
    amount: o.amount,
    currency: o.currency,
    testMode: true,
    status: status === "authorized" ? "pending" : status,
  };
}
