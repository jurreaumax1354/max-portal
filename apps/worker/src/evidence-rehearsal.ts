// Internal synthetic transport only. No network, callback or customer API.
import { verifiedCapture } from "../../customer-payments/src/index";
import type { Env } from "./types";
import {
  appendEvidence,
  evidenceGovernor,
  pairedCheckpoint,
} from "./financial-evidence";
import { sha256 } from "./access";
import { requireFact, type Fact } from "../../../icvs/mmos/evidence";

// A cumulative observation is never posted as another refund. Reconcile it
// against individual reviewed outcomes in the evidence stream.
export async function rehearseCapture(
  env: Env,
  staff: Request,
  adapter: D1Database,
  session: Record<string, unknown>,
) {
  const actor = await evidenceGovernor(env, staff);
  if (!actor) throw new Error("Staff session required");
  requireFact(typeof session.id === "string");
  const row = await adapter
    .prepare(
      "SELECT order_id,session_id,amount,currency FROM checkout_sessions WHERE session_id=?",
    )
    .bind(session.id)
    .first<Parameters<typeof verifiedCapture>[0]>();
  requireFact(row);
  const observed = verifiedCapture(row, session);
  const snapshot = JSON.stringify({
    version: 1,
    session: row.session_id,
    ...observed,
  });
  const digest = await sha256(snapshot);
  const receipt = "observation:" + digest;
  const existing = await adapter
    .prepare("SELECT snapshot FROM mmos_payment_outbox WHERE receipt=?")
    .bind(receipt)
    .first<{ snapshot: string }>();
  if (existing) requireFact(existing.snapshot === snapshot);
  else
    await adapter
      .prepare(
        "INSERT INTO mmos_payment_outbox(receipt,order_id,digest,snapshot,recorded_at) VALUES(?,?,?,?,?)",
      )
      .bind(receipt, row.order_id, digest, snapshot, Date.now())
      .run();
  const base = {
    orderId: row.order_id,
    basis: "test",
    verification: "local",
    correlation: session.id,
    currency: row.currency,
  } as const;
  const capture: Fact = {
    ...base,
    id: observed.captureId,
    source: "charge:" + observed.captureId,
    kind: "capture",
    minor: observed.captured,
  };
  const attempt = (outcome: string) =>
    adapter
      .prepare(
        "INSERT INTO mmos_payment_dispatch(attempt,receipt,outcome,recorded_at) VALUES(?,?,?,?)",
      )
      .bind(crypto.randomUUID(), receipt, outcome, Date.now())
      .run();
  const ack = await adapter
    .prepare(
      "SELECT attempt FROM mmos_payment_dispatch WHERE receipt=? AND outcome='acknowledged'",
    )
    .bind(receipt)
    .first();
  // A prior acknowledgement is not evidence that the restored journal
  // contains this receipt. Recheck without writing or silently repairing it.
  if (ack) {
    await pairedCheckpoint(env.DB, adapter);
    return receipt;
  }
  try {
    await appendEvidence(env, staff, capture);
    await appendEvidence(env, staff, {
      ...base,
      id: receipt,
      source: receipt,
      kind: "snapshot",
      minor: observed.refunded,
      reference: capture.id,
    });
  } catch (error) {
    await attempt("unknown");
    throw error;
  }
  await attempt("acknowledged");
  return receipt;
}
