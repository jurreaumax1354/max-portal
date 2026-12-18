import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { AsyncState, EmptyState } from "../components/AsyncState";
import { RefreshControl } from "../components/RefreshControl";
import { money } from "../types";
const load = (signal?: AbortSignal) =>
  api<{
    currencies: {
      currency: string;
      paidMinor: number;
      refundedMinor: number;
      paidOrders: number;
    }[];
    reportedMonthlyUsd: number;
    sampledAt: string;
  }>("/api/revenue", { signal });
export default function Revenue() {
  const state = useApi(load, 15000);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">PORTFOLIO INTELLIGENCE</div>
          <h1>
            Revenue<span className="title-dot">.</span>
          </h1>
          <p>Marketplace order status and reported portfolio revenue.</p>
        </div>
        <RefreshControl {...state} />
      </div>
      <AsyncState {...state} retry={state.reload} />
      {state.data && (
        <>
          <section className="panel">
            <h2>Marketplace order values</h2>
            <p className="muted">
              Snapshot taken <time dateTime={state.data.sampledAt}>
                {new Date(state.data.sampledAt).toLocaleString()}
              </time>.
            </p>
            {!state.data.currencies.length ? (
              <EmptyState>No marketplace orders recorded yet.</EmptyState>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Currency</th>
                      <th>Paid order face value · minor units</th>
                      <th>Face value of orders marked refunded · minor units</th>
                      <th>Paid orders</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.data.currencies.map((r) => (
                      <tr key={r.currency}>
                        <td>{r.currency}</td>
                        <td>{r.paidMinor.toLocaleString()}</td>
                        <td>{r.refundedMinor.toLocaleString()}</td>
                        <td>{r.paidOrders}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="muted">
              These totals use original order prices. A partial refund can place
              the full price in the refunded group. Review each currency separately.
              Actual refund amounts and bank settlement are unavailable here.
            </p>
          </section>
          <section className="panel">
            <h2>Commercial follow-up</h2>
            <p>
              Review catalog and seller intake in <Link to="/portal/marketplace">Marketplace operations</Link>.
              For revenue close, reconcile provider, payout and bank evidence before recording a settlement decision.
            </p>
          </section>
          <section className="panel">
            <h2>Reported monthly portfolio revenue</h2>
            <strong>{money(state.data.reportedMonthlyUsd)}</strong>
            <p className="muted">
              Existing reported USD inputs; separate from marketplace order values.
            </p>
          </section>
        </>
      )}
    </>
  );
}
