import { useState } from "react";
import {
  paymentReport,
  type PaymentEvidence,
} from "../../../../icvs/mmos/payment-evidence";
import { lineageFixture } from "../../../../tests/fixtures/revenue-lineage";

const cases = [
  "captured",
  "missing",
  "failed",
  "authorized",
  "pending",
  "cancelled",
  "refunded",
  "disputed",
  "reversed",
  "duplicate",
  "mismatch",
] as const;
export function PaymentEvidencePanel() {
  const [scenario, setScenario] = useState<(typeof cases)[number]>("captured");
  const input = lineageFixture("incomplete");
  const sessionId = "session-9";
  const event: PaymentEvidence = {
    eventId: "event-9",
    sessionId,
    orderId: input.order.orderId,
    currency: "USD",
    amount: scenario === "mismatch" ? 1100 : 1200,
    at: input.order.at,
    state:
      scenario === "missing" ||
      scenario === "duplicate" ||
      scenario === "mismatch"
        ? "captured"
        : scenario,
  };
  if (["captured", "refunded", "disputed", "reversed"].includes(event.state))
    event.captureId = "capture-9";
  if (event.state === "refunded") event.refunded = 1200;
  if (event.state === "disputed" || event.state === "reversed") {
    event.disputeId = "case-7";
    event.disputeMinor = 1200;
  }
  const events =
    scenario === "missing"
      ? []
      : scenario === "duplicate"
        ? [event, event]
        : [event];
  const result = paymentReport(input, sessionId, events);
  return (
    <section className="panel" style={{ overflowWrap: "anywhere" }}>
      <h2>Payment evidence · synthetic handoff</h2>
      <p>
        Compare a paid order with test notifications. No live event feed or
        settlement records are connected.
      </p>
      <label>
        Notification scenario{" "}
        <select
          value={scenario}
          onChange={(e) => {
            const value = cases.find((v) => v === e.target.value);
            if (value) setScenario(value);
          }}
        >
          {cases.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <p role="status">
        {result.issues.join(" · ") || "Capture agrees with the fixture order"}
      </p>
      <details>
        <summary>
          Inspect {events.length}{" "}
          {events.length === 1 ? "notification" : "notifications"} ·{" "}
          {input.order.orderId}
        </summary>
        <p>Expected: {sessionId} · USD 1200 minor units</p>
        {events.map((e, i) => (
          <p key={i}>
            {e.eventId} · {e.sessionId} · {e.state} · {e.currency} {e.amount}{" "}
            minor units · {new Date(e.at).toISOString()} {e.captureId}{" "}
            {e.disputeId} {e.disputeMinor && "· disputed " + e.disputeMinor}{" "}
            {e.refunded && "· cumulative refund " + e.refunded}
          </p>
        ))}
        {result.lineage.rows.map((row) => (
          <p key={row.category}>
            {row.category} · {row.status} — {row.reason}
          </p>
        ))}
      </details>
    </section>
  );
}
