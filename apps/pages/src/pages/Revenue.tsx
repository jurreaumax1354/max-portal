import { PaymentEvidencePanel } from "../components/PaymentEvidencePanel";
import { RevenueLineage } from "../components/RevenueLineage";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import { AsyncState, EmptyState } from "../components/AsyncState";
import { RefreshControl } from "../components/RefreshControl";
import { RevenueRehearsalExceptions } from "../components/RevenueRehearsalExceptions";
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
          <p>Marketplace order status and reported portfolio figures.</p>
        </div>
        <RefreshControl {...state} />
      </div>
      <AsyncState {...state} retry={state.reload} />
      {state.data && (
        <>
          <section className="panel">
            <h2>Marketplace order-status totals</h2>
            <p className="muted">
              Snapshot taken{" "}
              <time dateTime={state.data.sampledAt}>
                {new Date(state.data.sampledAt).toLocaleString()}
              </time>
              .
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
                      <th>
                        Face value of orders marked refunded · minor units
                      </th>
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
              the full price in the refunded group. Review each currency
              separately. Source: recorded Marketplace order states. These
              figures do not establish actual refund amounts, settlement or
              recognized revenue.
            </p>
          </section>
          <section className="panel">
            <h2>Commercial follow-up</h2>
            <p>
              Review catalog and seller intake in{" "}
              <Link to="/portal/marketplace">Marketplace operations</Link>. For
              revenue close, reconcile provider, payout and bank evidence before
              recording a settlement decision.
            </p>
          </section>
          <section className="panel">
            <h2>Reported monthly portfolio figure</h2>
            <strong>{money(state.data.reportedMonthlyUsd)}</strong>
            <p className="muted">
              Source: reported product figures summed in USD. This is a
              portfolio reporting input, not an independently verified balance.
            </p>
          </section>
        </>
      )}
      <section className="panel">
        <h2>Financial evidence and authority</h2>
        <dl>
          <dt>Payment initiation</dt>
          <dd>
            Not available in this view. An initiated payment is not a confirmed
            payment.
          </dd>
          <dt>Processor-reported success</dt>
          <dd>
            Not available in this view. Processor success does not confirm
            settlement.
          </dd>
          <dt>Settlement evidence</dt>
          <dd>
            Not verified. A paid order state does not establish settlement.
          </dd>
          <dt>Bank-confirmed receipt</dt>
          <dd>Not verified. No independent bank receipt is supplied.</dd>
          <dt>Recognized revenue</dt>
          <dd>
            Not verified. No authoritative recognition evidence is supplied.
          </dd>
          <dt>Available cash</dt>
          <dd>Not available. No authoritative balance is supplied.</dd>
          <dt>Spending authority</dt>
          <dd>
            Approval status not available. Reported amounts grant no permission
            to spend.
          </dd>
        </dl>
      </section>
      {state.data && <PaymentEvidencePanel />}
      {state.data && <RevenueLineage />}
      <RevenueRehearsalExceptions />
    </>
  );
}
