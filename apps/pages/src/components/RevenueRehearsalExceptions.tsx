import { useState } from "react";
import {
  revenueRehearsal,
  type SettlementCase,
} from "../../../../icvs/mmos/revenue-rehearsal";
import matrix from "../../../../tests/fixtures/revenue-matrix.json";

const cases: Record<SettlementCase, string> = {
  missing: "Missing settlement",
  matched: "Matching receipts",
  "in-transit": "Payout in transit",
  mismatch: "Bank receipt mismatch",
};

export function RevenueRehearsalExceptions() {
  const [settlement, setSettlement] = useState<SettlementCase>("missing");
  const summary = revenueRehearsal(
    matrix,
    1800000000000,
    {
      demandId: "learning-demand",
      capabilityId: "workshop",
      channelId: "storefront",
      consent: true,
      settlement,
    },
    true,
  ).exceptionSummary;
  return (
    <section className="panel">
      <h2>Synthetic rehearsal exceptions</h2>
      <p className="muted">
        Uses bundled training fixtures. Changing the scenario only recalculates
        this report in your browser. Evidence freshness, actual reporting basis
        and spending approvals cannot be assessed from these fixtures.
      </p>
      <label>
        Rehearsal scenario{" "}
        <select
          value={settlement}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (Object.hasOwn(cases, value))
              setSettlement(value as SettlementCase);
          }}
        >
          {Object.entries(cases).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {summary && (
        <>
          <p role="status">Exception count: {summary.count}</p>
          {summary.count === 0 ? (
            <p>No exceptions in this fixture.</p>
          ) : (
            <>
              <ul>
                {Object.entries(summary.breakdown).map(([category, count]) => (
                  <li key={category}>
                    {category}: {count}
                  </li>
                ))}
              </ul>
              {summary.entries.map((entry, index) => (
                <details key={`${entry.reference}-${entry.category}-${index}`}>
                  <summary>
                    {entry.category} · {entry.reference} · {entry.status}
                  </summary>
                  <p>
                    {entry.priority}: {entry.explanation}
                  </p>
                  <dl>
                    <dt>Observed</dt>
                    <dd>{entry.observed}</dd>
                    <dt>Expected</dt>
                    <dd>{entry.expected}</dd>
                  </dl>
                </details>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
