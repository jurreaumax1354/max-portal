import { readAssurance, storeAssurance } from "./financial-assurance-records";
import { dutyWindow } from "../../../icvs/mmos/mission";
import { auditAccess, sha256, staffIdentity } from "./access";
import type { Env } from "./types";
import {
  position,
  requireFact,
  validateFact,
  type Entry,
  type Fact,
} from "../../../icvs/mmos/evidence";

export const evidencePath = "/api/marketplace/financial-evidence";
const empty = "0".repeat(64);
type Row = { seq: number; previous: string; digest: string; payload: string };
type Checkpoint = { seq: number; digest: string };

function canonical(f: Fact) {
  validateFact(f);
  const {
    id,
    orderId,
    currency,
    basis,
    verification,
    source,
    correlation,
    kind,
    minor,
    reference,
    reason,
    proposal,
    expires,
  } = f;
  return JSON.stringify({
    id,
    orderId,
    currency,
    basis,
    verification,
    source,
    correlation,
    kind,
    minor,
    reference,
    reason,
    proposal,
    expires,
  });
}

export function proposalDigest(f: Fact, maker: string, revision: number) {
  return sha256(JSON.stringify(["mmos-v1", maker, revision, canonical(f)]));
}

export async function evidenceGovernor(env: Env, request: Request) {
  if (env.ENVIRONMENT !== "local-evidence" || env.ENV !== "development")
    return null;
  const actor = await staffIdentity(request, env);
  return actor?.role === "Governor" && actor.sessionId ? actor : null;
}

async function validateEntry(entry: Entry, history: Entry[]) {
  const { event: f, actor, authority, recordedAt, review } = entry;
  validateFact(f);
  requireFact(
    actor && authority === "Governor" && Number.isSafeInteger(recordedAt),
  );
  const prior = history.at(-1);
  if (f.kind === "approval") {
    requireFact(
      f.verification === "local" &&
        f.expires! > recordedAt &&
        f.expires! <= recordedAt + 900000,
    );
  }
  if (f.kind === "adjustment" || f.kind === "refund") {
    requireFact(
      review &&
        prior?.event.kind === "approval" &&
        prior.event.id === review.id,
    );
    requireFact(
      prior.actor === review.actor &&
        prior.actor !== actor &&
        prior.event.reference === f.id,
    );
    requireFact(
      prior.recordedAt <= recordedAt && prior.event.expires! > recordedAt,
    );
    requireFact(
      prior.event.proposal ===
        (await proposalDigest(f, actor, history.length - 1)),
    );
  } else requireFact(!review);
}

async function reconstruct(rows: Row[]) {
  let digest = empty;
  const orders = new Map<string, Entry[]>();
  const events = [];
  const eventIds = new Set<string>();
  const sources = new Set<string>();
  for (const row of rows) {
    requireFact(row.seq === events.length + 1 && row.previous === digest);
    digest = await sha256(JSON.stringify([row.seq, digest, row.payload]));
    requireFact(digest === row.digest);
    const entry: Entry = JSON.parse(row.payload);
    const history = orders.get(entry.event.orderId) ?? [];
    await validateEntry(entry, history);
    // Restored rows may come from a store without the insertion constraints.
    requireFact(!eventIds.has(entry.event.id) && !sources.has(entry.event.source));
    eventIds.add(entry.event.id);
    sources.add(entry.event.source);
    history.push(entry);
    orders.set(entry.event.orderId, history);
    events.push({ seq: row.seq, digest, ...entry });
  }
  return {
    checkpoint: { seq: events.length, digest },
    events,
    orders: [...orders.values()].map(position),
  };
}

async function readRows(db: D1Database) {
  return (
    await db
      .prepare(
        "SELECT seq,previous,digest,payload FROM mmos_evidence ORDER BY seq",
      )
      .all<Row>()
  ).results;
}

// Internal recovery check: anchor supplied separately from the restored database.
export async function verifyRecovery(db: D1Database, anchor: Checkpoint) {
  const { checkpoint } = await reconstruct(await readRows(db));
  requireFact(
    checkpoint.digest === anchor.digest && checkpoint.seq === anchor.seq,
  );
  return checkpoint;
}

// Internal only: no HTTP write handler. Approval is a prior, separately
// authenticated journal entry bound to maker, order revision and exact facts.
export async function appendEvidence(env: Env, request: Request, input: Fact) {
  const event: Fact = JSON.parse(canonical(input));
  const user = await evidenceGovernor(env, request);
  if (!user) throw new Error("Staff session required");
  const rows = await readRows(env.DB);
  const current = await reconstruct(rows);
  const prior = current.events.find((e) => e.event.id === event.id);
  if (prior) {
    requireFact(
      prior.actor === user.id && canonical(prior.event) === canonical(event),
    );
    return current.checkpoint;
  }
  const last = current.events
    .filter((e) => e.event.orderId === event.orderId)
    .at(-1);
  const entry: Entry = {
    event,
    actor: user.id,
    authority: "Governor",
    recordedAt: Date.now(),
  };
  if (last && (event.kind === "refund" || event.kind === "adjustment"))
    entry.review = { id: last.event.id, actor: last.actor };
  const payload = JSON.stringify(entry);
  const seq = rows.length + 1,
    previous = current.checkpoint.digest;
  const digest = await sha256(JSON.stringify([seq, previous, payload]));
  await reconstruct([...rows, { seq, previous, digest, payload }]);
  // The database trigger rejects competing writers at the same revision.
  await env.DB.prepare(
    "INSERT INTO mmos_evidence(seq,previous,digest,payload) VALUES(?,?,?,?)",
  )
    .bind(seq, previous, digest, payload)
    .run();
  return { seq, digest };
}

export async function journalView(db: D1Database) {
  return reconstruct(await readRows(db));
}

export async function verifyHistoricalReceipt(db: D1Database, id: string) {
  const row = (await readAssurance(db)).find(
    (item) =>
      item.id === id && item.event.kind === "read" && item.status === 200,
  );
  requireFact(row);
  const rows = await readRows(db);
  await reconstruct(rows);
  const revision = row.event.revision as number;
  requireFact(
    Number.isSafeInteger(revision) && revision >= 0 && revision <= rows.length,
  );
  const view = await reconstruct(rows.slice(0, revision));
  requireFact(
    JSON.stringify(row.event.checkpoint) === JSON.stringify(view.checkpoint) &&
      row.event.record === evidencePath &&
      row.event.evidenceDigest === view.checkpoint.digest,
  );
  return row;
}
export async function financialEvidence(request: Request, env: Env) {
  const respond = (data: unknown, status = 200) =>
    Response.json(data, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (env.ENVIRONMENT !== "local-evidence" || env.ENV !== "development")
    return respond({ error: "Not found" }, 404);
  const user = await evidenceGovernor(env, request);
  if (!user || request.method !== "GET") {
    const status = user ? 405 : 403;
    await auditAccess(env, request, user, status);
    return respond({ error: "Read-only Governor session required" }, status);
  }
  try {
    const rows = await readRows(env.DB);
    const at = new URL(request.url).searchParams.get("at");
    if (
      at !== null &&
      (!/^(0|[1-9][0-9]*)$/.test(at) || Number(at) > rows.length)
    ) {
      await auditAccess(env, request, user, 400);
      return respond({ error: "Invalid revision" }, 400);
    }
    const latest = await reconstruct(rows);
    const snapshot =
      at === null ? latest : await reconstruct(rows.slice(0, Number(at)));
    const prior = (await readAssurance(env.DB)).filter(
      (row) => row.event.kind !== "read",
    );
    const receipt = await storeAssurance(env.DB, crypto.randomUUID(), user.id, {
      kind: "read",
      record: evidencePath,
      revision: snapshot.checkpoint.seq,
      evidenceDigest: snapshot.checkpoint.digest,
      checkpoint: snapshot.checkpoint,
      sessionDigest: await sha256(user.sessionId!),
      role: user.role,
      at: Date.now(),
      purpose:
        at === null
          ? "current financial review"
          : "historical financial review",
      authority: "local-evidence Governor",
      retention: "local lab; custody policy pending",
      decision: "allowed",
      outcome: "snapshot prepared",
    });

    await auditAccess(env, request, user, 200);
    await env.DB.prepare(
      "INSERT INTO access_audit(id,actor,action,resource,status) VALUES (?,?,?,?,?)",
    )
      .bind(
        crypto.randomUUID(),
        user.id,
        "MMOS_READ",
        evidencePath +
          "#" +
          snapshot.checkpoint.seq +
          ":" +
          snapshot.checkpoint.digest,
        200,
      )
      .run();
    const asOf =
      at === null ? Date.now() : (snapshot.events.at(-1)?.recordedAt ?? 0);
    const duties = snapshot.orders.flatMap((order) => {
      if (!order.issues.length) return [];
      const history = snapshot.events.filter(
        (row) => row.event.orderId === order.orderId,
      );
      const assignment = history
        .slice()
        .reverse()
        .find(
          (row) =>
            row.event.kind === "duty" && row.event.verification === "local",
        );
      return [
        {
          orderId: order.orderId,
          owner: assignment?.actor ?? "D02 duty",
          reference: assignment?.event.id ?? history[0].event.id,
          ...dutyWindow(history[0].recordedAt, asOf, false),
        },
      ];
    });
    return respond({
      ...snapshot,
      duties,
      assurance: {
        receipt,
        records: prior.slice(-20).map(({ id, actor, status, event }) => ({
          id,
          actor,
          status,
          event: {
            kind: event.kind,
            outcome: event.outcome,
            role: event.role,
            order: event.order,
            checkpointId: event.checkpointId,
            reason: event.reason,
            net: event.net,
            currency: event.currency,
            supersedes: event.supersedes,
            checkpoint: event.checkpoint,
            revision: event.revision,
          },
        })),
      },
    });
  } catch {
    await auditAccess(env, request, user, 503);
    return respond({ error: "Evidence unavailable; review required" }, 503);
  }
}

// Offline only. Freeze both stores before sampling, and keep the returned
// fingerprint outside either backup. Never use a restore as its own anchor.
export async function pairedCheckpoint(db: D1Database, adapter: D1Database) {
  const journal = await reconstruct(await readRows(db));
  const sessions = (
    await adapter
      .prepare(
        "SELECT order_id,session_id,currency,amount FROM checkout_sessions ORDER BY order_id",
      )
      .all<{
        order_id: string;
        session_id: string;
        currency: string;
        amount: number;
      }>()
  ).results;
  const outbox = (
    await adapter
      .prepare(
        "SELECT receipt,order_id,digest,snapshot,recorded_at FROM mmos_payment_outbox ORDER BY receipt",
      )
      .all<{
        receipt: string;
        order_id: string;
        digest: string;
        snapshot: string;
      }>()
  ).results;
  const attempts = (
    await adapter
      .prepare(
        "SELECT attempt,receipt,outcome,recorded_at FROM mmos_payment_dispatch ORDER BY attempt",
      )
      .all<{ receipt: string; outcome: string }>()
  ).results;
  const acknowledged = new Set(
    attempts.filter((a) => a.outcome === "acknowledged").map((a) => a.receipt),
  );
  requireFact(
    outbox.length === acknowledged.size &&
      attempts.every((a) => acknowledged.has(a.receipt)),
  );
  for (const o of outbox) {
    requireFact(
      acknowledged.has(o.receipt) &&
        o.receipt === "observation:" + o.digest &&
        (await sha256(o.snapshot)) === o.digest,
    );
    const data = JSON.parse(o.snapshot);
    const session = sessions.find((row) => row.order_id === o.order_id);
    requireFact(
      session &&
        session.session_id === data.session &&
        session.amount === data.captured &&
        session.currency === data.currency,
    );
    const entry = journal.events.find((e) => e.event.id === o.receipt)?.event;
    const capture = journal.events.find(
      (e) => e.event.id === data.captureId,
    )?.event;
    requireFact(
      data.orderId === o.order_id &&
        entry?.kind === "snapshot" &&
        entry.reference === data.captureId &&
        entry.minor === data.refunded &&
        capture?.kind === "capture" &&
        capture.minor === data.captured,
    );
    for (const f of [entry, capture])
      requireFact(
        f.orderId === o.order_id &&
          f.currency === data.currency &&
          f.correlation === data.session &&
          f.basis === "test",
      );
  }
  for (const { event } of journal.events)
    if (event.kind === "snapshot" && event.id.startsWith("observation:"))
      requireFact(acknowledged.has(event.id));
  return sha256(
    JSON.stringify([
      "mmos-pair-v1",
      journal.checkpoint,
      sessions,
      outbox,
      attempts,
    ]),
  );
}
export async function verifyPair(
  db: D1Database,
  adapter: D1Database,
  anchor: string,
) {
  requireFact((await pairedCheckpoint(db, adapter)) === anchor);
}
