import { useState } from "react";
import { commercialScenario } from "../../../../icvs/mmos/commercial";

export default function MaxChessCommercialDrill() {
  const [drill, setDrill] = useState<ReturnType<typeof commercialScenario>>();
  const [report, setReport] = useState<ReturnType<ReturnType<typeof commercialScenario>["supportReport"]>>();
  return <section className="chess-board-area" aria-label="Commercial handoff rehearsal">
    <span className="chess-kicker">COMMERCIAL DIRECTORATE / LOCAL EXERCISE</span>
    <h2>Rehearse a support handoff</h2>
    <p>Use a synthetic order and review trail to practise routing a support exception. The exercise uses the existing commercial rehearsal policy and creates no offer, payment or approval.</p>
    <div className="battle-controls">
      <button type="button" onClick={() => {
        const next = commercialScenario();
        setDrill(next);
        setReport(next.supportReport());
      }}>Start synthetic rehearsal</button>
      {report && drill && report.overdue.length > 0 &&
        <button type="button" onClick={() => setReport(drill.recoverCase())}>Return case to support and resolve</button>}
    </div>
    {report && <>
      <p role="status">{report.overdue.length ? report.overdue.join(" · ") : "Synthetic exception resolved."}</p>
      <ol aria-label="Synthetic review receipts">
        {report.history.map(receipt => <li key={receipt.evidence}>{receipt.department} · {receipt.action} · {receipt.evidence}</li>)}
      </ol>
    </>}
  </section>;
}
