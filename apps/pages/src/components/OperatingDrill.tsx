import { useEffect, useState } from "react";
import { rehearsal, roster } from "../../../../icvs/mmos/mission";

export default function OperatingDrill() {
  const [session] = useState(rehearsal);
  const [view, setView] = useState(session.snapshot);
  useEffect(() => {
    if (view.closed) return;
    const timer = window.setInterval(() => setView(session.snapshot()), 30_000);
    return () => window.clearInterval(timer);
  }, [session, view.closed]);
  const run = (fn: () => void) => {
    fn();
    setView(session.snapshot());
  };
  const pending = view.tickets.filter((t) => !t.resolved);
  return (
    <section className="panel">
      <div className="eyebrow">Local exercise · synthetic data</div>
      <h2>Daily operating brief</h2>
      <p>{view.summary}</p>
      {view.financialCloseHeld && (
        <p>
          Financial close held: bank evidence missing. Completing training
          cannot release this hold.
        </p>
      )}
      <p role="status">
        {view.closed
          ? "Exercise complete"
          : pending.length + " open · close held until reviewed"}{" "}
        · Pilot decision: {view.decision || "Waiting for MAX"}
      </p>
      <p>
        Practice role handoffs. All responses are simulated and reset when you
        leave.
      </p>
      <details>
        <summary>16 departments · staffing and proposed ICVs</summary>
        <ul>
          {roster.map((r) => (
            <li key={r.unit}>
              {r.name} — {r.owner} · {r.capability}
            </li>
          ))}
        </ul>
      </details>
      <h3>Duty queue</h3>
      {pending.map((t) => (
        <p key={t.id}>
          {t.label} · Owner: {t.owner}
          <br />
          <small>
            Age: {Math.floor(t.ageMs / 60_000)} min · Due:{" "}
            <time dateTime={new Date(t.dueAt).toISOString()}>
              {new Date(t.dueAt).toUTCString()}
            </time>{" "}
            · Policy: {t.policy}
            {t.overdue && <strong> · Overdue</strong>}
          </small>{" "}
          <button
            type="button"
            onClick={() =>
              run(() =>
                t.assigned
                  ? session.resolve(
                      t.id,
                      t.unit + " lead",
                      "Exercise receipt " + t.id,
                    )
                  : session.assign(t.id),
              )
            }
          >
            {t.assigned ? "Record simulated resolution" : "Assign to " + t.unit}
          </button>
        </p>
      ))}
      {!view.decision && (
        <button
          type="button"
          onClick={() =>
            run(() =>
              session.decide(
                "MAX",
                "Reject",
                "Training: insufficient launch evidence",
              ),
            )
          }
        >
          Simulate MAX declining pilot
        </button>
      )}
      {view.decision && !pending.length && !view.closed && (
        <button
          type="button"
          onClick={() =>
            run(() =>
              session.close(
                view.reviewed ? "D11 reviewer" : "D11 preparer",
                "Training receipt",
              ),
            )
          }
        >
          {view.reviewed
            ? "Simulate independent review"
            : "Prepare daily close"}
        </button>
      )}
      <details>
        <summary>Exercise history ({view.events.length})</summary>
        <ol>
          {view.events.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ol>
      </details>
    </section>
  );
}
