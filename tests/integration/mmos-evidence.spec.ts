import {
  sealRecovery,
  restoreAssurance,
} from "../../apps/worker/src/paired-recovery";
import { recordAllocation } from "../../apps/worker/src/payout-assurance";
import {
  readAssurance,
  storeAssurance,
} from "../../apps/worker/src/financial-assurance-records";
import { verifyHistoricalReceipt } from "../../apps/worker/src/financial-evidence";
import { commandPath } from "../../apps/worker/src/mission-control";
import type { Duty } from "../../icvs/mmos/command";
import { rehearseCapture } from "../../apps/worker/src/evidence-rehearsal";
import {
  applyD1Migrations,
  createExecutionContext,
  env,
  waitOnExecutionContext,
} from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-plugin";
import { beforeAll, expect, it } from "vitest";
import worker from "../../apps/worker/src/index";
import market from "../../apps/worker/src/marketplace-worker";
import {
  appendEvidence,
  evidencePath,
  financialEvidence,
  proposalDigest,
  verifyRecovery,
  pairedCheckpoint,
  verifyPair,
} from "../../apps/worker/src/financial-evidence";
import { sha256 } from "../../apps/worker/src/access";
import type { Env } from "../../apps/worker/src/types";
import type { Fact } from "../../icvs/mmos/evidence";

const bindings = env as unknown as Env & {
  TEST_MIGRATIONS: D1Migration[];
  TEST_PAYMENT_MIGRATIONS: D1Migration[];
  TEST_EVIDENCE: D1Migration[];
  OTHER_DB: D1Database;
};
const lab = {
  ...bindings,
  ENV: "development",
  ENVIRONMENT: "local-evidence",
  STAFF_JWT_SECRET: crypto.randomUUID(),
};
const { DB } = lab;
const request = (token = "", method = "GET", query = "") =>
  new Request("https://portal.test" + evidencePath + query, {
    method,
    headers: { Authorization: "Bearer " + token },
  });
async function call(req: Request) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(req, lab, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
async function login(credential: string) {
  const res = await call(
    new Request("https://portal.test/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": "192.0.2.1",
      },
      body: JSON.stringify({ credential }),
    }),
  );
  expect(res.status).toBe(200);
  return ((await res.json()) as { accessToken: string }).accessToken;
}
let maker: string, reviewer: string, operator: string;
beforeAll(async () => {
  const staff = JSON.parse(bindings.STAFF_CREDENTIALS!);
  for (const id of [
    "lab-founder",
    "lab-lead-D09",
    "lab-payout-approver",
    "lab-payout-conflict",
  ])
    staff.push({
      id,
      role: "Governor",
      tokenSha256: await sha256("synthetic-" + id),
    });
  lab.STAFF_CREDENTIALS = JSON.stringify(staff);
  await applyD1Migrations(DB, lab.TEST_MIGRATIONS);
  await applyD1Migrations(
    DB,
    lab.TEST_EVIDENCE.filter((m) => m.name.endsWith("0001_evidence.sql")),
  );
  maker = await login("synthetic-test-token");
  reviewer = await login("synthetic-second-governor-token");
  operator = await login("synthetic-operator-token");
});
function fact(
  orderId: string,
  id: string,
  kind: Fact["kind"],
  minor: number,
  ref?: string,
): Fact {
  return {
    id: orderId + id,
    orderId,
    source: "source-" + orderId + id,
    correlation: "run-" + orderId,
    currency: "USD",
    verification: "local",
    basis: "synthetic",
    kind,
    minor,
    reference: ref ? orderId + ref : undefined,
  };
}
const post = (event: Fact, who = maker) =>
  appendEvidence(lab, request(who), event);
async function view(at?: number) {
  const res = await call(
    request(maker, "GET", at === undefined ? "" : "?at=" + at),
  );
  expect(res.status).toBe(200);
  return (await res.json()) as {
    events: { event: Fact }[];
    orders: { orderId: string; totals: unknown; issues: string[] }[];
  };
}
async function approve(event: Fact, who = reviewer) {
  const rev = (await view()).events.filter(
    (row) => row.event.orderId === event.orderId,
  ).length;
  return post(
    {
      ...fact(event.orderId, "approve-" + event.id, "approval", 0),
      reference: event.id,
      proposal: await proposalDigest(event, "governor", rev),
      expires: Date.now() + 60000,
    },
    who,
  );
}

it("authenticates live staff sessions, denies customer and delegated writes and records reads", async () => {
  await DB.prepare(
    "INSERT INTO customer_accounts(id,identity_subject,name) VALUES('buyer','subject','Synthetic')",
  ).run();
  await DB.prepare("INSERT INTO customer_sessions VALUES(?,?,?)")
    .bind(await sha256("a".repeat(64)), "buyer", Date.now() + 60000)
    .run();
  const customer = request();
  customer.headers.set("Cookie", "max_session=" + "a".repeat(64));
  expect((await call(customer)).status).toBe(401);
  expect((await call(request())).status).toBe(401);
  expect(
    (await financialEvidence(request(maker), { ...lab, ENV: "production" }))
      .status,
  ).toBe(404);
  expect(
    (
      await financialEvidence(request(maker), {
        ...lab,
        ENVIRONMENT: "production",
      })
    ).status,
  ).toBe(404);
  expect((await call(request(operator))).status).toBe(403);
  expect((await call(request("synthetic-test-token"))).status).toBe(403);
  expect((await market.fetch(request(maker), lab)).status).toBe(404);
  expect((await call(request(maker, "POST"))).status).toBe(405);
  await expect(
    post(fact("auth", "c", "capture", 1), operator),
  ).rejects.toThrow();
  expect((await call(request(maker))).headers.get("Cache-Control")).toContain(
    "no-store",
  );
  expect(
    await DB.prepare(
      "SELECT actor FROM access_audit WHERE resource=? AND status=200",
    )
      .bind(evidencePath)
      .first(),
  ).toEqual({ actor: "governor" });
});

it("appends, replays, rejects collisions and preserves history through a reviewed fee correction", async () => {
  const capture = fact("first", "c", "capture", 1200);
  const checkpoint = await post(capture);
  expect(await post(capture)).toEqual(checkpoint);
  await expect(post({ ...capture, minor: 1199 })).rejects.toThrow();
  await expect(post({ ...capture, id: "other" })).rejects.toThrow();
  const fee = fact("first", "fee", "fee", 40, "c");
  const before = await post(fee);
  const credit = {
    ...fact("first", "credit", "adjustment", 10, "fee"),
    reason: "fee credit",
  };
  await expect(post(credit)).rejects.toThrow();
  await approve(credit);
  await expect(post({ ...credit, minor: 11 })).rejects.toThrow();
  await post(credit);
  expect(
    (await view(before.seq)).orders.find((o) => o.orderId === "first")?.totals,
  ).toMatchObject({ fees: 40, adjustments: 0, net: 1160 });
  const latest = await view();
  expect(
    latest.orders.find((o) => o.orderId === "first")?.totals,
  ).toMatchObject({ fees: 40, adjustments: 10, net: 1170 });
  expect(latest.events.at(-1)).toMatchObject({
    review: { actor: "second-governor" },
    event: { reference: fee.id },
  });
  await expect(
    DB.exec("UPDATE mmos_evidence SET payload='{}'"),
  ).rejects.toThrow();
  await expect(DB.exec("DELETE FROM mmos_evidence")).rejects.toThrow();
  await expect(
    DB.exec(
      "INSERT OR REPLACE INTO mmos_evidence(seq,previous,digest,payload) SELECT seq,previous,digest,payload FROM mmos_evidence",
    ),
  ).rejects.toThrow();
});

it("rejects maker approval and non-local evidence claims", async () => {
  await post(fact("self", "c", "capture", 500));
  await post(fact("self", "f", "fee", 30, "c"));
  const credit = {
    ...fact("self", "a", "adjustment", 5, "f"),
    reason: "credit",
  };
  await approve(credit, maker);
  await expect(post(credit)).rejects.toThrow();
  await expect(
    post({ ...credit, basis: "production" as Fact["basis"] }),
  ).rejects.toThrow();
  await post({
    ...fact("self", "u", "bank", 20, "f"),
    verification: "unverified",
  });
  expect(
    (await view()).orders.find((o) => o.orderId === "self")?.issues,
  ).toContain("Unverified evidence held");
});

it("reserves once, releases failures and distinguishes multiple partial and full outcomes", async () => {
  const f = (id: string, kind: Fact["kind"], minor: number, ref = "c") =>
    fact("sale", id, kind, minor, ref);
  await post(fact("sale", "c", "capture", 1299));
  await post(f("r0", "reserve", 1000));
  await expect(post(f("excess", "reserve", 300))).rejects.toThrow();
  await post(f("failed", "failed", 1000, "r0"));
  for (const [i, amount] of [100, 300, 899].entries()) {
    await post(f("r" + (i + 1), "reserve", amount));
    const refund = f("success" + i, "refund", amount, "r" + (i + 1));
    await approve(refund);
    const checkpoint = await post(refund);
    expect(await post(refund)).toEqual(checkpoint);
    const order = (await view()).orders.find((o) => o.orderId === "sale");
    expect(order?.totals).toMatchObject({
      remaining: [1199, 899, 0][i],
      reserved: 0,
      status: i === 2 ? "refunded" : "paid",
    });
  }
  await expect(post(f("extra", "reserve", 1))).rejects.toThrow();
});

it("requires a linked bank receipt, verifies backup and rejects truncated or altered evidence", async () => {
  await post(fact("cash", "c", "capture", 900));
  await post(fact("cash", "snapshot", "snapshot", 0, "c"));
  await post(fact("cash", "statement", "settlement", 900, "c"));
  await post(fact("cash", "transfer", "payout", 900, "statement"));
  expect(
    (await view()).orders.find((o) => o.orderId === "cash")?.totals,
  ).toMatchObject({ bank: null, payout: 900 });
  const head = await post(fact("cash", "bank", "bank", 900, "transfer"));
  expect((await view()).orders.find((o) => o.orderId === "cash")).toMatchObject(
    { issues: [], totals: { bank: 900, discrepancy: 0 } },
  );
  const backup = lab.OTHER_DB;
  await applyD1Migrations(
    backup,
    lab.TEST_EVIDENCE.filter((m) => m.name.endsWith("0001_evidence.sql")),
  );
  const rows = (
    await DB.prepare(
      "SELECT seq,previous,digest,payload FROM mmos_evidence ORDER BY seq",
    ).all<{ seq: number; previous: string; digest: string; payload: string }>()
  ).results;
  const copy = rows.map((r) =>
    backup
      .prepare(
        "INSERT INTO mmos_evidence(seq,previous,digest,payload) VALUES(?,?,?,?)",
      )
      .bind(r.seq, r.previous, r.digest, r.payload),
  );
  await backup.batch(copy.slice(0, -1));
  await expect(verifyRecovery(backup, head)).rejects.toThrow();
  await copy.at(-1)!.run();
  expect(await verifyRecovery(backup, head)).toEqual(head);
  await backup.exec("DROP TRIGGER mmos_no_update");
  await backup
    .prepare(
      "UPDATE mmos_evidence SET payload=replace(payload,'900','901') WHERE seq=?",
    )
    .bind(head.seq)
    .run();
  await expect(verifyRecovery(backup, head)).rejects.toThrow();
});

it("rejects expired and stale approvals, wrong evidence basis and revoked readers", async () => {
  await post(fact("expired", "c", "capture", 500));
  await post(fact("expired", "f", "fee", 50, "c"));
  const credit = {
    ...fact("expired", "a", "adjustment", 10, "f"),
    reason: "credit",
  };
  await expect(
    post(
      {
        ...fact("expired", "review", "approval", 0, "a"),
        expires: Date.now() - 100,
        proposal: await proposalDigest(credit, "governor", 2),
      },
      reviewer,
    ),
  ).rejects.toThrow();
  await approve(credit);
  await post(fact("expired", "s", "snapshot", 0, "c"));
  await expect(post(credit)).rejects.toThrow();
  await expect(
    post({ ...fact("expired", "s2", "snapshot", 0, "c"), basis: "test" }),
  ).rejects.toThrow();
  const session = await login("synthetic-second-governor-token");
  const claims = (await (
    await call(
      new Request("https://portal.test/api/session", {
        headers: request(session).headers,
      }),
    )
  ).json()) as { sessionId: string };
  await DB.prepare("UPDATE staff_sessions SET revoked_at=? WHERE id=?")
    .bind(Date.now(), claims.sessionId)
    .run();
  expect((await call(request(session))).status).toBe(401);
});

it("replays test checkout evidence through a separate outbox without inventing refund movements", async () => {
  const adapter = lab.OTHER_DB;
  await applyD1Migrations(adapter, lab.TEST_PAYMENT_MIGRATIONS);
  await applyD1Migrations(
    adapter,
    lab.TEST_EVIDENCE.filter((m) => m.name.endsWith("0002_payment_outbox.sql")),
  );
  await adapter
    .prepare(
      "INSERT INTO checkout_sessions(order_id,customer_id,amount,currency,title,return_url,created_at,session_id) VALUES('adapter','buyer',1200,'USD','Synthetic','https://market.test',0,'cs_test_lab')",
    )
    .run();
  const session = {
    id: "cs_test_lab",
    livemode: false,
    status: "complete",
    payment_status: "paid",
    amount_total: 1200,
    currency: "usd",
    client_reference_id: "adapter",
    metadata: { orderId: "adapter" },
    payment_intent: {
      livemode: false,
      status: "succeeded",
      latest_charge: {
        id: "ch_lab",
        livemode: false,
        status: "succeeded",
        paid: true,
        captured: true,
        amount: 1200,
        amount_captured: 1200,
        amount_refunded: 300,
        refunded: false,
        currency: "usd",
      },
    },
  };
  const run = () => rehearseCapture(lab, request(maker), adapter, session);
  const old = await pairedCheckpoint(DB, adapter);
  const receipt = await run();
  const anchor = await pairedCheckpoint(DB, adapter);
  await verifyPair(DB, adapter, anchor);
  await expect(verifyPair(DB, adapter, old)).rejects.toThrow();
  const stale = {
    ...lab,
    DB: {
      prepare(sql: string) {
        if (sql.includes("FROM mmos_evidence"))
          return DB.prepare(
            sql.replace(
              "FROM mmos_evidence",
              "FROM (SELECT * FROM mmos_evidence WHERE seq<2)",
            ),
          );
        return DB.prepare(sql);
      },
    },
  } as unknown as Env;
  await expect(verifyPair(stale.DB, adapter, anchor)).rejects.toThrow();
  await expect(
    rehearseCapture(stale, request(maker), adapter, session),
  ).rejects.toThrow();
  expect(await run()).toBe(receipt);
  const at = Date.now();
  const sealed = await sealRecovery(
    DB,
    adapter,
    { id: "journal", digest: "a".repeat(64), capturedAt: at },
    { id: "adapter", digest: "b".repeat(64), capturedAt: at },
    at,
  );
  const bytes = { journal: "a".repeat(64), adapter: "b".repeat(64) };
  for (const [j, manifest, actual, expected] of [
    [DB, sealed.manifest, bytes, "verified"],
    [stale.DB, sealed.manifest, bytes, "rejected"],
    [DB, sealed.manifest, { ...bytes, adapter: "" }, "rejected"],
    [DB, { ...sealed.manifest, issuedAt: at + 1 }, bytes, "rejected"],
    [
      DB,
      { ...sealed.manifest, adapter: sealed.manifest.journal },
      bytes,
      "rejected",
    ],
  ] as const) {
    const result = await restoreAssurance(
      lab,
      request(maker),
      j,
      adapter,
      manifest,
      sealed.id,
      actual,
    );
    expect(result.outcome).toBe(expected);
    expect(
      (await readAssurance(DB))
        .filter((row) => row.event.attempt === result.attempt)
        .map((row) => row.event.outcome),
    ).toEqual(["started", expected]);
  }
  await expect(
    restoreAssurance(
      lab,
      request(operator),
      DB,
      adapter,
      sealed.manifest,
      sealed.id,
      bytes,
    ),
  ).rejects.toThrow();
  const interrupted = {
    ...lab,
    DB: {
      prepare(sql: string) {
        const statement = DB.prepare(sql);
        if (!sql.startsWith("INSERT INTO access_audit")) return statement;
        return {
          bind(...args: unknown[]) {
            if (String(args[0]).endsWith(":result"))
              throw Error("Simulated interruption");
            return statement.bind(...args);
          },
        };
      },
    },
  } as unknown as Env;
  await expect(
    restoreAssurance(
      interrupted,
      request(maker),
      DB,
      adapter,
      sealed.manifest,
      sealed.id,
      bytes,
    ),
  ).rejects.toThrow("interruption");
  const attempts = (await readAssurance(DB)).filter(
    (row) => row.event.kind === "recovery",
  );
  const last = attempts.at(-1)!;
  expect(last.event.outcome).toBe("started");
  expect(
    attempts.filter((row) => row.event.attempt === last.event.attempt),
  ).toHaveLength(1);
  const order = (await view()).orders.find((o) => o.orderId === "adapter");
  expect(order?.issues).toContain("Provider refund discrepancy");
  expect(order?.totals).toMatchObject({ refunded: 0, remaining: 1200 });
  expect(
    await adapter
      .prepare(
        "SELECT count(*) AS n FROM mmos_payment_dispatch WHERE outcome='acknowledged'",
      )
      .first(),
  ).toEqual({ n: 1 });
});

function command(token: string, body?: object) {
  return new Request("https://portal.test" + commandPath, {
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    method: body ? "POST" : "GET",
    body: JSON.stringify(body),
  });
}
it("records exact historical read revision and digest", async () => {
  const head = await post(fact("audit", "origin", "capture", 100));
  for (const { seq, digest } of [{ seq: 0, digest: "0".repeat(64) }, head]) {
    const res = await call(request(maker, "GET", "?at=" + seq));
    expect(res.status).toBe(200);
    expect(
      await DB.prepare(
        "SELECT actor FROM access_audit WHERE action='MMOS_READ' AND resource=?",
      )
        .bind(evidencePath + "#" + seq + ":" + digest)
        .first(),
    ).toEqual({ actor: "governor" });
  }
});
it("reserves decisions, scopes department work and retains evidence through closure", async () => {
  const lead = await login("synthetic-lab-lead-D09");
  const founder = await login("synthetic-lab-founder");
  const create = {
    action: "Create",
    dept: "D10",
    description: "Review delivery",
    risk: "Delay",
    impact: "Failed order",
    recommendation: "Hold",
    scope: "reserved",
    owner: "icv",
    evidence: "local:001",
  };
  expect((await call(command(""))).status).toBe(401);
  expect((await call(command(operator, create))).status).toBe(403);
  expect((await call(command(lead, create))).status).toBe(403);
  expect((await market.fetch(command(maker), lab)).status).toBe(404);
  const created = await call(command(maker, create));
  expect(created.status).toBe(201);
  let item = await created.json<Duty>();
  expect(item.decision).toBe("Submitted");
  expect(await (await call(command(lead))).json()).toMatchObject({ tasks: [] });
  const send = async (
    token: string,
    action: string,
    status: number,
    revision = item.revision,
  ) => {
    const result = await call(
      command(token, {
        actor: "lab-founder",
        id: item.id,
        action,
        revision,
        note: "Bounded simulation",
        evidence: "local:" + revision,
      }),
    );
    expect(result.status).toBe(status);
    if (status === 201) item = await result.json<Duty>();
  };
  await send(lead, "Start", 404);
  await send(maker, "Review", 403);
  await send(founder, "Approve", 403);
  await send(maker, "Start", 403);
  await send(reviewer, "Review", 201);
  await send(maker, "Approve", 403);
  await send(reviewer, "Approve", 403);
  await send(founder, "Approve", 201);
  await send(maker, "Start", 201);
  await send(maker, "Complete", 409, 1);
  await send(maker, "Attach", 201);
  await send(maker, "Escalate", 201);
  await send(maker, "Complete", 201);
  await send(maker, "Close", 201);
  await send(maker, "Start", 403);
  const saved = await (await call(command(maker))).json<{ tasks: Duty[] }>();
  expect(saved.tasks[0]).toMatchObject({
    state: "Closed",
    decision: "Approved",
    escalated: true,
    revision: 8,
  });
  expect(saved.tasks[0].history.slice(0, 3).map((h) => h.actor)).toEqual([
    "governor",
    "second-governor",
    "lab-founder",
  ]);
  expect(saved.tasks[0].history[0].evidence).toBe("local:001");
});

it("reconstructs original and corrected read receipts and refuses altered evidence context", async () => {
  const original = await post(fact("history", "c", "capture", 1000));
  await post(fact("history", "f", "fee", 40, "c"));
  const adjustment = {
    ...fact("history", "a", "adjustment", 20, "f"),
    reason: "Correct synthetic fee",
  };
  await approve(adjustment);
  const corrected = await post(adjustment);
  const ids = [];
  for (const checkpoint of [original, corrected]) {
    const result = await call(request(maker, "GET", "?at=" + checkpoint.seq));
    const body = await result.json<{
      assurance: { receipt: { id: string } };
    }>();
    const id = body.assurance.receipt.id;
    ids.push(id);
    expect((await verifyHistoricalReceipt(DB, id)).event).toMatchObject({
      checkpoint,
      revision: checkpoint.seq,
      role: "Governor",
      purpose: "historical financial review",
    });
    expect(
      (await call(request(operator, "GET", "?at=" + checkpoint.seq))).status,
    ).toBe(403);
  }
  expect(ids[0]).not.toBe(ids[1]);
  await expect(verifyHistoricalReceipt(DB, "missing")).rejects.toThrow();
  const receipt = (await verifyHistoricalReceipt(DB, ids[0])).event;
  await storeAssurance(DB, "conflicting-revision", "governor", {
    ...receipt,
    checkpoint: corrected,
    evidenceDigest: corrected.digest,
  });
  await expect(
    verifyHistoricalReceipt(DB, "conflicting-revision"),
  ).rejects.toThrow();
  const saved = await DB.prepare("SELECT resource FROM access_audit WHERE id=?")
    .bind(ids[0])
    .first<{ resource: string }>();
  await DB.prepare("UPDATE access_audit SET resource=? WHERE id=?")
    .bind(saved!.resource.replace("Governor", "Operator"), ids[0])
    .run();
  try {
    await expect(verifyHistoricalReceipt(DB, ids[0])).rejects.toThrow();
  } finally {
    await DB.prepare("UPDATE access_audit SET resource=? WHERE id=?")
      .bind(saved!.resource, ids[0])
      .run();
  }
});

it("reconciles allocation revisions and refuses accounts mapped to the same person", async () => {
  const approver = await login("synthetic-lab-payout-approver");
  const samePerson = await login("synthetic-lab-payout-conflict");
  const order = "alloc";
  await post(fact(order, "c", "capture", 1001));
  const prepare = {
    action: "prepare",
    mode: "basis-points",
    order,
    expected: 0,
    shares: [
      { beneficiary: "z", units: 5000 },
      { beneficiary: "a", units: 5000 },
    ],
  } as const;
  const submit = (
    token: string,
    command: Parameters<typeof recordAllocation>[2],
  ) => recordAllocation(lab, request(token), command);
  await expect(submit(operator, prepare)).rejects.toThrow();
  await expect(
    submit(maker, {
      ...prepare,
      shares: [prepare.shares[0], prepare.shares[0]],
    }),
  ).rejects.toThrow();
  const first = await submit(maker, prepare);
  expect(first.rows.map((r) => [r.beneficiary, r.minor])).toEqual([
    ["a", 501],
    ["z", 500],
  ]);
  await expect(submit(maker, prepare)).rejects.toThrow("Conflicting");
  await expect(
    submit(approver, { action: "approve", order, expected: 1 }),
  ).rejects.toThrow();
  await expect(
    submit(maker, { action: "review", order, expected: 1 }),
  ).rejects.toThrow("Distinct");
  await submit(reviewer, { action: "review", order, expected: 1 });
  await expect(
    submit(samePerson, { action: "approve", order, expected: 2 }),
  ).rejects.toThrow("Distinct");
  expect(
    (await submit(approver, { action: "approve", order, expected: 2 })).outcome,
  ).toBe("approved");
  await post(fact(order, "reservation", "reserve", 101, "c"));
  const refund = fact(order, "r", "refund", 101, "reservation");
  await approve(refund);
  await post(refund);
  await expect(
    submit(maker, {
      ...prepare,
      expected: 3,
      mode: "fixed",
      shares: [{ beneficiary: "a", units: 901 }],
    }),
  ).rejects.toThrow("reconcile");
  const replacement = await submit(maker, {
    ...prepare,
    expected: 3,
    mode: "fixed",
    shares: [{ beneficiary: "a", units: 900 }],
  });
  expect(replacement).toMatchObject({
    net: 900,
    supersedes: "allocation:alloc:3",
    outcome: "pending",
  });
  await post(fact(order, "fee", "fee", 20, "c"));
  const adjustment = {
    ...fact(order, "credit", "adjustment", 5, "fee"),
    reason: "Post-allocation fee credit",
  };
  await approve(adjustment);
  await post(adjustment);
  await expect(
    submit(reviewer, { action: "review", order, expected: 4 }),
  ).rejects.toThrow("position changed");
  const rejected = await submit(reviewer, {
    action: "reject",
    order,
    expected: 4,
  });
  expect(rejected.outcome).toBe("rejected");
  await expect(
    submit(approver, { action: "approve", order, expected: 5 }),
  ).rejects.toThrow();
  expect(
    (await readAssurance(DB))
      .filter((row) => row.event.kind === "allocation")
      .map((row) => row.event.outcome),
  ).toEqual(["pending", "reviewed", "approved", "pending", "rejected"]);
  expect(
    await submit(maker, {
      ...prepare,
      expected: 5,
      mode: "fixed",
      shares: [{ beneficiary: "a", units: 885 }],
    }),
  ).toMatchObject({ net: 885, outcome: "pending" });
});
