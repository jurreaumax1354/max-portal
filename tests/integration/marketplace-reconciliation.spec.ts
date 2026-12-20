import { afterEach, beforeEach, expect, it, vi } from "vitest";
import adapter from "../../apps/customer-payments/src/index";
import { db, install, legacyId, origin, payments, pilot } from "../fixtures/marketplace-pilot";

beforeEach(() => install(1299));
afterEach(() => vi.unstubAllGlobals());
const adapterConfig = { DB: payments, MARKETPLACE_ORIGIN: origin, STRIPE_SECRET_KEY: "sk_test_fixture" };
const ref = "cs_test_pilot";

async function fixture(storage?: Fetcher) {
  let paid = false,
    drop = false;
  const creates: string[] = [];
  const upstream = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin !== "https://api.stripe.com") throw new Error("Unexpected synthetic target");
    if (init?.method === "POST") {
      creates.push(new Headers(init.headers).get("Idempotency-Key")!);
      if (drop) throw new Error("accepted but lost upstream");
      return Response.json({ id: ref, url: "https://checkout.stripe.com/c/pay/" + ref, livemode: false });
    }
    if (url.pathname !== "/v1/checkout/sessions/" + ref) return new Response(null, { status: 404 });
    return Response.json({
      id: ref,
      livemode: false,
      client_reference_id: id,
      metadata: { orderId: id },
      amount_total: 1299,
      currency: "usd",
      status: paid ? "complete" : "open",
      payment_status: paid ? "paid" : "unpaid",
      payment_intent: {
        livemode: false,
        status: "succeeded",
        latest_charge: {
          id: "ch_fixture",
          livemode: false,
          status: "succeeded",
          paid: true,
          amount: 1299,
          currency: "usd",
          captured: true,
          amount_captured: 1299,
          refunded: false,
          amount_refunded: 0,
        },
      },
    });
  });
  vi.stubGlobal("fetch", upstream);
  const dispatch = (url: string, init?: RequestInit) => adapter.fetch(new Request(url, init), adapterConfig);
  const binding = vi.fn(dispatch);
  const f = pilot({ fetch: binding } as unknown as Fetcher, storage);
  const id = await f.buy();
  const order = () => db.prepare("SELECT * FROM marketplace_orders WHERE id=?").bind(id).first();
  const original = (await order())!;
  const checkout = () => f.call("/api/orders/" + id + "/checkout", {});
  const state = () =>
    db.prepare("SELECT state FROM marketplace_attempts WHERE order_id=?").bind(id).first("state");
  const preserve = async (provider: string | null = null, status = "pending") => {
    expect(await order()).toMatchObject({
      id,
      status,
      provider_ref: provider,
      accepted_terms: original.accepted_terms,
      review_ref_hash: original.review_ref_hash,
      accepted_at: original.accepted_at,
      release_id: original.release_id,
      customer_id: original.customer_id,
      price_minor: 1299,
      currency: "USD",
    });
    expect(creates).toEqual([id]);
    expect(await db.prepare("SELECT count(*) AS n FROM customer_library").first("n")).toBe(
      status === "paid" ? 1 : 0,
    );
  };
  const lose = async () => {
    binding.mockImplementationOnce(async (url, init) => {
      const saved = await dispatch(url, init);
      if (!saved.ok) throw Error("adapter failed");
      throw Error("adapter response lost");
    });
    expect((await checkout()).status).toBe(503);
    await preserve();
    expect(await state()).toBe("unknown");
  };
  return {
    ...f,
    id,
    checkout,
    lose,
    dispatch,
    binding,
    preserve,
    state,
    creates,
    confirm: () => {
      paid = true;
    },
    drop: () => {
      drop = true;
    },
  };
}

it("recovers lost Marketplace response automatically without a second initiation", async () => {
  const f = await fixture();
  await f.lose();
  await f.tick();
  expect(await f.state()).toBe("linked");
  await f.preserve(ref);
});
it("returns the saved open session on retry via read only receipt", async () => {
  const f = await fixture();
  await f.lose();
  const result = await f.checkout();
  expect(await result.json()).toMatchObject({ id: f.id, url: "https://checkout.stripe.com/c/pay/" + ref });
  expect(f.binding.mock.calls[1][0]).toBe("https://payments.internal/receipts/" + f.id);
  await f.preserve(ref);
});
it.each(["schedule", "retry"])(
  "recovers by %s after reference persistence becomes available",
  async (mode) => {
    const f = await fixture();
    await db
      .prepare(
        "CREATE TRIGGER lost BEFORE UPDATE OF provider_ref ON marketplace_orders BEGIN SELECT RAISE(ABORT,'lost'); END",
      )
      .run();
    expect((await f.checkout()).status).toBe(503);
    await f.tick();
    await f.preserve();
    expect(await f.state()).toBe("unavailable");
    await db.prepare("DROP TRIGGER lost").run();
    if (mode === "schedule") await f.tick();
    else expect((await f.checkout()).status).toBe(200);
    await f.preserve(ref);
  },
);
it.each(["lost upstream reply", "adapter storage failure"])(
  "holds no match after %s even if upstream ignores idempotency",
  async (fault) => {
    const f = await fixture();
    if (fault === "lost upstream reply") f.drop();
    else
      await payments
        .prepare(
          "CREATE TRIGGER lost BEFORE UPDATE OF session_id ON checkout_sessions BEGIN SELECT RAISE(ABORT,'lost'); END",
        )
        .run();
    expect((await f.checkout()).status).toBe(503);
    expect((await f.checkout()).status).toBe(503);
    await f.tick();
    expect(await f.state()).toBe("no_match");
    await f.preserve();
  },
);
it("holds an unavailable lookup and resumes only after verified evidence", async () => {
  const f = await fixture();
  await f.lose();
  f.binding.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await f.tick();
  expect(await f.state()).toBe("unavailable");
  await f.preserve();
  await f.tick();
  await f.preserve(ref);
});
it.each(["multiple", "conflicting", "amount", "currency", "customerId", "orderId"])(
  "quarantines %s evidence even when the original reports paid",
  async (fault) => {
    const f = await fixture();
    if (fault === "multiple") await f.lose();
    else expect((await f.checkout()).status).toBe(200);
    f.binding.mockImplementationOnce(async (url, init) => {
      const data = await (await f.dispatch(url, init)).json<{ matches: Record<string, unknown>[] }>();
      const match = data.matches[0];
      if (fault === "multiple") data.matches.push({ ...match, id: "cs_test_extra" });
      else if (fault === "conflicting") match.id = "cs_test_extra";
      else match[fault] = "wrong";
      return Response.json(data);
    });
    expect((await f.checkout()).status).toBe(503);
    expect(await f.state()).toBe("conflict");
    if (["multiple", "conflicting"].includes(fault)) {
      expect(
        await db
          .prepare("SELECT evidence FROM marketplace_attempt_events WHERE evidence LIKE '%cs_test_extra%'")
          .first(),
      ).toBeTruthy();
    }
    f.confirm();
    await f.tick();
    await f.call("/api/orders/" + f.id);
    expect((await f.checkout()).status).toBe(503);
    await f.preserve(fault === "multiple" ? null : ref);
  },
);
it("ignores duplicate and out-of-order unsupported notifications; only verified capture grants once", async () => {
  const f = await fixture();
  await f.lose();
  for (const status of ["paid", "paid", "pending", "failed"]) {
    const body = { orderId: f.id, status };
    expect((await f.call("/api/payments/webhook", body)).status).toBe(404);
    expect(
      (await f.dispatch("https://payments.internal/webhook", { method: "POST", body: JSON.stringify(body) }))
        .status,
    ).toBe(404);
  }
  await f.preserve();
  f.confirm();
  await f.tick();
  await f.tick();
  expect((await f.call("/api/payments/webhook", { orderId: f.id, status: "failed" })).status).toBe(404);
  await f.preserve(ref, "paid");
});
it("keeps account history passive and unreviewed pending orders unchanged", async () => {
  const f = await fixture();
  const legacy = () => db.prepare("SELECT * FROM marketplace_orders WHERE id=?").bind(legacyId).first();
  const before = await legacy();
  await f.lose();
  expect(await (await f.call("/api/orders")).json()).toEqual([
    expect.objectContaining({ id: f.id, status: "pending" }),
  ]);
  expect(await (await f.call("/api/orders", undefined, true)).json()).toEqual([
    expect.objectContaining({ id: legacyId }),
  ]);
  expect((await f.call("/api/orders/" + legacyId + "/checkout", {}, true)).status).toBe(409);
  expect((await f.call("/api/orders/" + f.id + "/checkout", {}, true)).status).toBe(404);
  expect(f.binding).toHaveBeenCalledTimes(1);
  await f.tick();
  expect(await legacy()).toEqual(before);
  await f.preserve(ref);
});

it("does not promote paid evidence while a conflicting receipt is in flight", async () => {
  const f = await fixture();
  expect((await f.checkout()).status).toBe(200);
  f.confirm();
  let start!: () => void, finish!: () => void;
  const started = new Promise<void>((resolve) => {
    start = resolve;
  });
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  f.binding.mockImplementationOnce(async (url, init) => {
    const data = await (await f.dispatch(url, init)).json<{ matches: { id: string }[] }>();
    data.matches[0].id = "cs_test_conflict";
    start();
    await done;
    return Response.json(data);
  });
  const retry = f.checkout();
  await started;
  try {
    expect(await (await f.call("/api/orders/" + f.id)).json()).toMatchObject({ status: "pending" });
  } finally {
    finish();
  }
  expect((await retry).status).toBe(503);
  expect(await f.state()).toBe("conflict");
  await f.preserve(ref);
});
it("holds concurrent initiations to one provider call", async () => {
  const f = await fixture();
  const results = await Promise.all([f.checkout(), f.checkout()]);
  expect(results.some((r) => r.status === 200)).toBe(true);
  await f.preserve(ref);
});

it("keeps recovered payment separate from pinned retrieval and fails closed on refund", async () => {
  const storage = vi.fn(async () => new Response("approved bytes", {
    headers: { "X-Generation": "gen-v1", "X-Version": "v1" },
  }));
  const f = await fixture({ fetch: storage } as unknown as Fetcher);
  await f.lose();
  expect((await f.call("/api/downloads", { releaseId: "r" })).status).toBe(403);
  f.confirm();
  await f.tick();
  await f.preserve(ref, "paid");
  expect(storage).not.toHaveBeenCalled();
  await db.prepare("UPDATE marketplace_releases SET download_ref='replacement' WHERE id='r'").run();
  const grant = await (await f.call("/api/downloads", { releaseId: "r" })).json<{ url: string }>();
  const result = await f.call(grant.url);
  expect(new Uint8Array(await result.arrayBuffer())).toEqual(new TextEncoder().encode("approved bytes"));
  f.binding.mockResolvedValueOnce(Response.json({
    orderId: f.id, amount: 1299, currency: "USD", testMode: true, status: "refunded",
  }));
  expect((await f.call(grant.url)).status).toBe(403);
  expect(storage).toHaveBeenCalledTimes(1);
  expect(await db.prepare("SELECT status FROM marketplace_orders WHERE id=?").bind(f.id).first("status")).toBe("refunded");
});
