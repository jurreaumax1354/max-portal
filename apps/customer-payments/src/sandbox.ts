// Private adapter port only. Never accept URLs, amounts, provider selection or command
// names from a storefront request. No live transport is installed.
export type Provider = "stripe" | "paypal" | "square" | "braintree";
export type Action =
  "create" | "status" | "authorize" | "capture" | "cancel" | "refund";
type Row = {
  adapter: Provider;
  order_id: string;
  customer_id: string;
  amount: number;
  currency: string;
  session_id: string | null;
};
export type Command = {
  path: string;
  body?: Record<string, unknown>;
  method?: "GET" | "POST" | "PUT";
  encoding?: "form" | "sdk";
};
type Params = {
  id: string;
  amount: number;
  currency: string;
  ref: string;
  key: string;
  nonce?: string;
};
const decimal = (n: number) => (n / 100).toFixed(2);
function tender(p: Params) {
  if (!p.nonce) throw Error("Sandbox token required");
  return p.nonce;
}
export const adapters: Record<
  Provider,
  (action: Action, p: Params) => Command
> = {
  stripe(a, p) {
    const path = "payment_intents/" + p.ref;
    switch (a) {
      case "create":
        return {
          path: "payment_intents",
          body: {
            amount: p.amount,
            currency: p.currency.toLowerCase(),
            capture_method: "manual",
            "metadata[orderId]": p.id,
          },
          encoding: "form",
        };
      case "authorize":
        return {
          path: path + "/confirm",
          body: { payment_method: tender(p) },
          encoding: "form",
        };
      case "status":
        return { path, method: "GET" };
      case "refund":
        return {
          path: "refunds",
          body: { payment_intent: p.ref, amount: p.amount },
          encoding: "form",
        };
      default:
        return { path: path + "/" + a, body: {}, encoding: "form" };
    }
  },
  paypal(a, p) {
    const amount = { value: decimal(p.amount), currency_code: p.currency };
    switch (a) {
      case "create":
        return {
          path: "v2/checkout/orders",
          body: {
            intent: "AUTHORIZE",
            purchase_units: [{ reference_id: p.id, custom_id: p.id, amount }],
          },
        };
      case "authorize":
        return { path: "v2/checkout/orders/" + p.ref + "/authorize", body: {} };
      case "status":
        return { path: "v2/checkout/orders/" + p.ref, method: "GET" };
      case "refund":
        return {
          path: "v2/payments/captures/" + p.ref + "/refund",
          body: { amount },
        };
      default:
        return {
          path:
            "v2/payments/authorizations/" +
            p.ref +
            (a === "cancel" ? "/void" : "/capture"),
          body: a === "cancel" ? {} : { amount, final_capture: true },
        };
    }
  },
  square(a, p) {
    const amount_money = { amount: p.amount, currency: p.currency };
    switch (a) {
      case "create":
        return {
          path: "v2/payments",
          body: {
            idempotency_key: p.key,
            source_id: tender(p),
            reference_id: p.id,
            amount_money,
            autocomplete: false,
          },
        };
      case "authorize":
        throw Error("Authorized on create");
      case "status":
        return { path: "v2/payments/" + p.ref, method: "GET" };
      case "refund":
        return {
          path: "v2/refunds",
          body: { payment_id: p.ref, amount_money, idempotency_key: p.key },
        };
      default:
        return {
          path:
            "v2/payments/" + p.ref + (a === "cancel" ? "/cancel" : "/complete"),
          body: {},
        };
    }
  },
  braintree(a, p) {
    if (a === "authorize") throw Error("Authorized on create");
    const name = {
      create: "sale",
      status: "find",
      capture: "submitForSettlement",
      cancel: "void",
      refund: "refund",
    }[a];
    return {
      path: "transaction." + name,
      encoding: "sdk",
      body:
        a === "create"
          ? {
              amount: decimal(p.amount),
              orderId: p.id,
              paymentMethodNonce: tender(p),
              options: { submitForSettlement: false },
            }
          : { transactionId: p.ref },
    };
  },
};

type State =
  | "pending"
  | "authorized"
  | "paid"
  | "failed"
  | "refunded"
  | "refund_pending"
  | "settled";
export type Receipt = {
  provider: Provider;
  sandbox: true;
  orderId: string;
  customerId: string;
  amount: number;
  currency: string;
  ref: string;
  nextRef?: string;
  state: State;
};
export interface SandboxPort {
  provider: Provider;
  environment: "sandbox";
  // Server-owned, provider-authenticated response projection. Must establish order lineage.
  execute(command: Command, key: string, action: Action): Promise<Receipt>;
}
const valid = (ref: string) =>
  typeof ref === "string" && /^[a-zA-Z0-9_-]{1,192}$/.test(ref);
const transitions: Record<Action, State[]> = {
  create: ["pending", "authorized", "failed"],
  authorize: ["authorized", "failed"],
  capture: ["paid", "pending", "failed"],
  cancel: ["failed"],
  refund: ["refund_pending", "refunded"],
  status: [
    "pending",
    "authorized",
    "failed",
    "paid",
    "settled",
    "refund_pending",
    "refunded",
  ],
};
// The caller is the private checkout service, after server-side order review.
export async function reserveSandbox(
  db: D1Database,
  provider: Provider,
  row: Omit<Row, "session_id" | "adapter">,
) {
  if (
    !Object.hasOwn(adapters, provider) ||
    !/^[a-z0-9_-]{1,36}$/i.test(row.order_id) ||
    !row.customer_id ||
    row.currency !== "USD" ||
    !Number.isSafeInteger(row.amount) ||
    row.amount < 1 ||
    row.amount > 99999999
  )
    throw Error("Invalid reservation");
  await db
    .prepare(
      "INSERT OR IGNORE INTO checkout_sessions(order_id,customer_id,amount,currency,adapter,title,return_url,created_at) VALUES(?,?,?,?,?,'Private sandbox','',?)",
    )
    .bind(
      row.order_id,
      row.customer_id,
      row.amount,
      row.currency,
      provider,
      Date.now(),
    )
    .run();
  const match = await db
    .prepare(
      "SELECT 1 FROM checkout_sessions WHERE order_id=? AND customer_id=? AND amount=? AND currency=? AND adapter=?",
    )
    .bind(row.order_id, row.customer_id, row.amount, row.currency, provider)
    .first();
  if (!match) throw Error("Reservation conflict");
}
export async function sandboxAction(
  db: D1Database,
  port: SandboxPort,
  order: string,
  action: Action,
  nonce?: string,
) {
  if (
    port.environment !== "sandbox" ||
    !Object.hasOwn(adapters, port.provider) ||
    !Object.hasOwn(transitions, action)
  )
    throw Error("Sandbox only");
  const row = await db
    .prepare("SELECT * FROM checkout_sessions WHERE order_id=?")
    .bind(order)
    .first<Row>();
  if (
    !row ||
    row.adapter !== port.provider ||
    !Number.isSafeInteger(row.amount) ||
    row.amount <= 0 ||
    row.currency !== "USD" ||
    row.session_id
  )
    throw Error("Unbound USD sandbox order required");
  const last = await db
    .prepare(
      "SELECT rowid,* FROM sandbox_actions WHERE order_id=? ORDER BY rowid DESC LIMIT 1",
    )
    .bind(order)
    .first<{
      rowid: number;
      action: Action;
      provider: string;
      reference: string;
      outcome: State | null;
    }>();
  let ref = last?.reference ?? "";
  if (action === "status" && port.provider !== "stripe")
    ref =
      (await db
        .prepare(
          "SELECT reference FROM sandbox_actions WHERE order_id=? AND action='create'",
        )
        .bind(order)
        .first<string>("reference")) ?? "";
  if (
    (last && (last.provider !== port.provider || !valid(ref))) ||
    (!last && action !== "create") ||
    (action === "create" && last) ||
    (action === "authorize" && last?.outcome !== "pending") ||
    (["capture", "cancel"].includes(action) &&
      last?.outcome !== "authorized") ||
    (action === "refund" &&
      last?.outcome !== "paid" &&
      last?.outcome !== "settled")
  )
    throw Error("Invalid payment transition");
  const key = order + ":" + action;
  const cmd = adapters[port.provider](action, {
    id: order,
    amount: row.amount,
    currency: row.currency,
    nonce,
    ref,
    key,
  });
  // Claim before dispatch. Ambiguous writes require independent lookup, never a blind retry.
  if (action !== "status") {
    const claim = await db
      .prepare(
        `INSERT OR IGNORE INTO sandbox_actions(order_id,provider,action,reference)
 SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM sandbox_actions WHERE order_id=? AND outcome IS NULL)
 AND COALESCE((SELECT outcome FROM sandbox_actions WHERE order_id=? ORDER BY rowid DESC LIMIT 1),'')=?`,
      )
      .bind(
        order,
        port.provider,
        action,
        ref,
        order,
        order,
        last?.outcome ?? "",
      )
      .run();
    if (!claim.meta.changes) throw Error("Duplicate or unsettled command");
  }
  // A status lookup may resolve the claim during dispatch. Never report a
  // losing response as the persisted outcome; require a fresh read instead.
  const r = await port.execute(cmd, key, action);
  if (
    !r ||
    r.sandbox !== true ||
    r.provider !== port.provider ||
    r.orderId !== order ||
    r.customerId !== row.customer_id ||
    r.amount !== row.amount ||
    r.currency !== row.currency ||
    !valid(r.ref) ||
    (ref && r.ref !== ref) ||
    !valid(r.nextRef ?? r.ref) ||
    !transitions[action].includes(r.state)
  )
    throw Error("Unverified payment response");
  if (
    action === "status" &&
    last &&
    (last.outcome === null ||
      last.outcome === "pending" ||
      last.outcome === "refund_pending") &&
    transitions[last.action].includes(r.state)
  ) {
    const updated = await db
      .prepare(
        "UPDATE sandbox_actions SET outcome=?,reference=? WHERE rowid=? AND outcome IS ?",
      )
      .bind(r.state, r.nextRef ?? last.reference, last.rowid, last.outcome)
      .run();
    if (!updated.meta.changes) throw Error("Concurrent payment update; reconcile again");
  }
  if (action !== "status") {
    const updated = await db
      .prepare(
        "UPDATE sandbox_actions SET outcome=?,reference=? WHERE order_id=? AND provider=? AND action=? AND outcome IS NULL",
      )
      .bind(r.state, r.nextRef ?? r.ref, order, port.provider, action)
      .run();
    if (!updated.meta.changes) throw Error("Concurrent payment update; reconcile again");
  }
  return {
    orderId: order,
    status: r.state,
    reference: r.nextRef ?? r.ref,
    testMode: true,
  };
}

// A private service can inject these ports. No endpoint accepts user-controlled
// base URLs, a live environment switch, a card number or a client amount.
type RestProvider = Exclude<Provider, "braintree">;
const endpoints = {
  stripe: "https://api.stripe.com/v1/",
  paypal: "https://api-m.sandbox.paypal.com/",
  square: "https://connect.squareupsandbox.com/",
};
export function restSandbox(
  provider: RestProvider,
  token: string,
  project: (raw: unknown, action: Action, key: string) => Promise<Receipt>,
  send: typeof fetch = fetch,
): SandboxPort {
  if (
    !Object.hasOwn(endpoints, provider) ||
    !token || /\s/.test(token) ||
    (provider === "stripe" && !token.startsWith("sk_test_"))
  )
    throw Error("Missing sandbox authorization");
  return {
    provider,
    environment: "sandbox",
    async execute(cmd, key, action) {
      if (!/^[a-zA-Z0-9_/-]+$/.test(cmd.path) || cmd.path.startsWith("/"))
        throw Error("Invalid operation");
      const headers = new Headers({ Authorization: "Bearer " + token });
      if (provider !== "square" && cmd.method !== "GET")
        headers.set(
          provider === "stripe" ? "Idempotency-Key" : "PayPal-Request-Id",
          key,
        );
      if (provider === "paypal") headers.set("Prefer", "return=representation");
      if (cmd.body)
        headers.set(
          "Content-Type",
          cmd.encoding === "form"
            ? "application/x-www-form-urlencoded"
            : "application/json",
        );
      const body =
        cmd.encoding === "form"
          ? new URLSearchParams(
              Object.entries(cmd.body ?? {}).map(([k, v]) => [k, String(v)]),
            )
          : JSON.stringify(cmd.body);
      const response = await send(endpoints[provider] + cmd.path, {
        method: cmd.method ?? "POST",
        headers,
        body,
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw Error("Sandbox request failed");
      const raw =
        response.status === 204 && action === "cancel" && provider === "paypal"
          ? null
          : await response.json();
      if (raw === null && response.status !== 204)
        throw Error("Invalid response");
      if (
        provider === "stripe" &&
        (raw as { livemode?: boolean })?.livemode !== false
      )
        throw Error("Test response required");
      return project(raw, action, key);
    },
  };
}
type Gateway = {
  sale: (data: object) => Promise<unknown>;
  find: (ref: string) => Promise<unknown>;
  submitForSettlement: (ref: string) => Promise<unknown>;
  void: (ref: string) => Promise<unknown>;
  refund: (ref: string) => Promise<unknown>;
};
export function braintreeSandbox(
  sdk: { environment: "sandbox"; transaction: Gateway },
  project: (raw: unknown, action: Action, key: string) => Promise<Receipt>,
): SandboxPort {
  if (sdk.environment !== "sandbox") throw Error("Sandbox required");
  return {
    provider: "braintree",
    environment: "sandbox",
    async execute(cmd, key, action) {
      const method = cmd.path.split(".")[1] as keyof Gateway;
      if (
        !cmd.body ||
        !["sale", "find", "submitForSettlement", "void", "refund"].includes(
          method,
        )
      )
        throw Error("Unknown SDK operation");
      const result =
        method === "sale"
          ? await sdk.transaction.sale(cmd.body)
          : await sdk.transaction[method](String(cmd.body.transactionId));
      return project(result, action, key);
    },
  };
}

// Synthetic settlement matching only. No balance, revenue or entitlements change.
export async function matchSandboxSettlement(
  db: D1Database,
  statement: {
    provider: Provider;
    order: string;
    reference: string;
    amount: number;
    currency: string;
    fee: number;
    net: number;
  },
) {
  const s = statement;
  if (
    !Number.isSafeInteger(s.fee) ||
    s.fee < 0 ||
    s.net < 0 ||
    s.amount - s.fee !== s.net
  )
    return false;
  const [reported, result] = await db.batch(
    ["settlement_reported", "settlement_reconciled"].map((kind) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO sandbox_events(order_id,provider,reference,kind)
 SELECT o.order_id,o.adapter,a.reference,? FROM checkout_sessions o
 JOIN sandbox_actions a ON a.order_id=o.order_id AND a.provider=o.adapter
 WHERE o.order_id=? AND o.adapter=? AND a.reference=? AND a.action='capture' AND a.outcome='paid'
 AND o.amount=? AND o.currency=? AND NOT EXISTS(SELECT 1 FROM sandbox_events WHERE order_id=o.order_id AND kind='refund_completed') AND NOT EXISTS (SELECT 1 FROM sandbox_actions r WHERE r.order_id=o.order_id AND r.action='refund')`,
        )
        .bind(kind, s.order, s.provider, s.reference, s.amount, s.currency),
    ),
  );
  return reported.meta.changes === 1 && result.meta.changes === 1;
}
