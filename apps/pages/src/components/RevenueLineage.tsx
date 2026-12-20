import { useState } from "react";
import { reconcileLineage } from "../../../../icvs/mmos/revenue-lineage";
import {
  lineageFixture,
  scenarios,
} from "../../../../tests/fixtures/revenue-lineage";

export function RevenueLineage() {
  const [scenario, setScenario] =
    useState<keyof typeof scenarios>("incomplete");
  const input = lineageFixture(scenario);
  const { rows, counts, exceptionCount } = reconcileLineage(input);
  const { review, order } = input;
  const stamp = (n: number) => new Date(n).toISOString();
  return (
    <section className="panel" style={{ overflowWrap: "anywhere" }}>
      <h2>Order reconciliation · synthetic evidence</h2>
      <p className="muted">
        Independent USD training case. The staff totals above contain no order
        references. A match here only confirms agreement between fixture
        records. Real sources remain unverified.
      </p>
      <label>
        Evidence scenario{" "}
        <select
          style={{ maxWidth: "100%" }}
          value={scenario}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (Object.hasOwn(scenarios, value))
              setScenario(value as keyof typeof scenarios);
          }}
        >
          {Object.entries(scenarios).map(([key, title]) => (
            <option key={key} value={key}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <p>
        Marketplace review {review.id} → {order.orderId} ({order.status}) →
        Revenue {input.reports[0]?.id ?? "record unavailable"}
      </p>
      <p className="muted">
        Reviewed {stamp(review.at)} · Accepted {stamp(order.acceptedAt)} ·
        Report cutoff {stamp(input.asOf)}. Amounts in minor units. Record times
        below in UTC milliseconds.
      </p>
      <p role="status">
        Exceptions: {exceptionCount}{" "}
        {Object.entries(counts).map(([key, count]) => (
          <span key={key}>
            {" "}
            · {key}: {count}
          </span>
        ))}
      </p>
      {rows.map((row) => (
        <details key={row.category} style={{ paddingBlock: "0.45rem" }}>
          <summary style={{ cursor: "pointer" }}>
            {row.category} · {row.status}
          </summary>
          <p>{row.reason}</p>
          <dl>
            <dt>Observed</dt>
            <dd>{row.observed}</dd>
            <dt>Expected</dt>
            <dd>{row.expected}</dd>
          </dl>
        </details>
      ))}
    </section>
  );
}
