import { useId, useState } from "react";
import { api } from "../api/client";
import { useApi } from "../hooks/useApi";
import type { Entry, position } from "../../../../icvs/mmos/evidence";

interface Register {
  assurance?: {
    receipt: { id: string; digest: string };
    records: {
      id: string;
      status: number;
      actor: string;
      event: Record<string, unknown>;
    }[];
  };
  duties: {
    orderId: string;
    owner: string;
    reference: string;
    ageMs: number;
    dueAt: number;
    overdue: boolean;
    policy: string;
  }[];
  checkpoint: { seq: number; digest: string };
  events: (Entry & { seq: number; digest: string })[];
  orders: ReturnType<typeof position>[];
}

const load = (signal: AbortSignal) =>
  api<Register>("/api/marketplace/financial-evidence", { signal });

export default function FinancialEvidence() {
  const [open, setOpen] = useState(false);
  const registerId = useId();
  return (
    <section className="panel">
      <button type="button" aria-expanded={open} aria-controls={registerId} onClick={() => setOpen(!open)}>
        {open ? "Close financial evidence" : "Inspect financial evidence"}
      </button>
      <div id={registerId} hidden={!open}>{open && <RegisterView />}</div>
    </section>
  );
}

function RegisterView() {
  const state = useApi(load);
  const busy = state.loading || state.refreshing;
  const retry = (
    <button type="button" aria-disabled={busy} onClick={() => !busy && state.reload()}>
      {state.error || busy ? "Retry evidence read" : "Refresh evidence"}
    </button>
  );
  return (
    <div>
      {retry}
      {busy ? (
        <p role="status">Checking evidence…</p>
      ) : !state.data || state.error ? (
        <p role="alert">Evidence unavailable. No financial position confirmed.</p>
      ) : (
        <RegisterDetails register={state.data} />
      )}
    </div>
  );
}

function RegisterDetails({ register }: { register: Register }) {
  const { orders, events, checkpoint, duties, assurance } = register;
  return (
    <>
      <h2>Financial evidence register</h2>
      <p>
        Read only · Isolated records · No external or production verification
      </p>
      <p>
        Recovery checkpoint {checkpoint.seq} ·{" "}
        <code style={{ overflowWrap: "anywhere" }}>{checkpoint.digest}</code>
      </p>
      {!orders.length && <p>No evidence recorded.</p>}
      <h3>Financial control assurance</h3>
      <p>
        Local synthetic evidence only. Managed recovery, institutional custody
        and provider settlement remain unverified.
      </p>
      <p>
        R2 · Read receipt: {assurance?.receipt.id ?? "Unknown"} ·
        Revision {checkpoint.seq}
      </p>
      {(["recovery", "allocation"] as const).map((kind) => {
        const records =
          assurance?.records.filter(
            (row) =>
              row.event.kind === kind || row.event.kind === kind + "-denial",
          ) ?? [];
        return (
          <details key={kind} open>
            <summary>
              {kind === "recovery"
                ? "R1 · Paired recovery"
                : "R3 · Payout allocation and review"}
            </summary>
            {!records.length && <p>Unknown · No recorded verification</p>}
            <ul>
              {[...records].reverse().map((row) => (
                <li key={row.id}>
                  <strong>{String(row.event.outcome)}</strong> · {row.actor} ·{" "}
                  {String(row.event.role ?? "")} ·{" "}
                  {String(row.event.order ?? row.event.checkpointId ?? "")} ·
                  Reference {row.id}
                  {row.event.reason ? " · " + String(row.event.reason) : ""}
                  {typeof row.event.net === "number"
                    ? " · " +
                      row.event.net +
                      " " +
                      String(row.event.currency) +
                      " minor units"
                    : ""}
                  {row.event.kind === "allocation" &&
                  records.some((newer) => newer.event.supersedes === row.id)
                    ? " · Superseded"
                    : ""}
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      <h3>Reconciliation exceptions</h3>
      {!orders.some((order) => order.issues.length) && (
        <p>No local exceptions recorded.</p>
      )}
      {orders
        .filter((order) => order.issues.length)
        .map((order) => (
          <p key={order.orderId}>
            {order.orderId} · {order.issues.join(" · ")}
          </p>
        ))}
      <h4>Duty at review time</h4>
      {duties.map((duty) => (
        <p key={duty.orderId}>
          {duty.orderId} · Owner: {duty.owner} · Age:{" "}
          {Math.floor(duty.ageMs / 60000)} min · Due:{" "}
          {new Date(duty.dueAt).toUTCString()} · Policy: {duty.policy} ·
          Evidence: {duty.reference}
          {duty.overdue && <strong> · Overdue — escalate to D11</strong>}
        </p>
      ))}
      {orders.map(({ orderId, basis, currency, totals }) => (
        <article key={orderId}>
          <h3>
            {orderId} · {basis} · {currency} minor units
          </h3>
          {totals ? (
            <div className="table-wrap">
              <table>
                <caption>Financial position for {orderId} ({currency} minor units)</caption>
                <thead>
                  <tr>
                    <th>Capture</th>
                    <th>Refunds</th>
                    <th>Reserved</th>
                    <th>Remaining</th>
                    <th>Fees</th>
                    <th>Adjustments</th>
                    <th>Net</th>
                    <th>Settlement</th>
                    <th>Provider payout</th>
                    <th>Bank match</th>
                    <th>Difference</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {[
                      totals.captured,
                      totals.refunded,
                      totals.reserved,
                      totals.remaining,
                      totals.fees,
                      totals.adjustments,
                      totals.net,
                      totals.settlement,
                      totals.payout,
                      totals.bank,
                      totals.discrepancy,
                    ].map((value, index) => (
                      <td key={index}>{value ?? "Unknown"}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <p>Position unknown</p>
          )}
          <h4>Audit and correction history</h4>
          {events
            .filter((row) => row.event.orderId === orderId)
            .map(
              ({
                event: f,
                seq,
                actor,
                authority,
                recordedAt,
                review,
                digest,
              }) => (
                <details key={seq} style={{ overflowWrap: "anywhere" }}>
                  <summary>
                    #{seq} · {f.kind} · {f.id} ·{" "}
                    {f.verification === "local"
                      ? "Locally checked"
                      : "Unverified — held"}
                  </summary>
                  <p>
                    {new Date(recordedAt).toISOString()} · {actor} ({authority})
                  </p>
                  <p>
                    Source: {f.source} · Correlation: {f.correlation} · Value:{" "}
                    {f.minor}
                  </p>
                  {f.reference && <p>Linked record: {f.reference}</p>}
                  {f.reason && <p>{f.reason}</p>}
                  {review && (
                    <p>
                      Approval: {review.id} · Reviewer: {review.actor}
                    </p>
                  )}
                  {f.proposal && (
                    <p>
                      Proposal: {f.proposal} · Expiry:{" "}
                      {new Date(f.expires!).toISOString()}
                    </p>
                  )}
                  <p>
                    Evidence digest: <code>{digest}</code>
                  </p>
                </details>
              ),
            )}
        </article>
      ))}
    </>
  );
}
