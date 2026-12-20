import { useState } from "react";
import { openReviewCase } from "../../../../icvs/unofficialChessReview";
import { downloadRecord } from "../../../marketplace/src/chess/replayArchive";
import fixture from "./unofficialMatch.json?raw";

import second from "./unofficialMatchB.json?raw";

const labels = {
  start: "Begin review", review: "Mark reviewed · unofficial", reject: "Reject review",
  block: "Flag a blocker", reopen: "Reopen review",
};

type Desk = Awaited<ReturnType<typeof openReviewCase>>;

export default function MaxChessReview() {
  const [cases, setCases] = useState<Desk[]>([]);
  const [selected, select] = useState(0);
  const desk = cases[selected];
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  async function open() {
    setPending(true);
    setError(false);
    try {
      setCases(await Promise.all([openReviewCase("A", fixture), openReviewCase("B", second)]));
    }
    catch { setError(true); }
    finally { setPending(false); }
  }
  return <section className="chess-board-area chess-unofficial-review" aria-label="Unofficial result review" style={{ overflowWrap: "anywhere" }}>
    <span className="chess-kicker">COMPETITION DIRECTORATE / LOCAL REHEARSAL</span>
    <h2>Unofficial result review</h2>
    <p>Synthetic match only. Findings stay in memory until you leave this desk. No publication or rating changes.</p>
    {error && <p role="alert">Source unverified or rejected. Review unavailable.</p>}
    {desk ? <>
      <label>Review case <select value={selected} onChange={event => select(Number(event.target.value))}>
        {cases.map((item, index) => {
          const { reviewId, source: { snapshot } } = item.read();
          return <option key={reviewId} value={index}>{snapshot.matchId} · {snapshot.seats.w} vs {snapshot.seats.b}</option>;
        })}
      </select></label>
      <RecordDesk key={selected} desk={desk} />
    </> :
      <div className="battle-controls"><button disabled={pending} onClick={open}>
        {pending ? "Checking source…" : "Open synthetic record"}</button></div>}
  </section>;
}

function RecordDesk({ desk }: { desk: Desk }) {
  const [view, setView] = useState(desk.read);
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState("");
  async function exportAudit() {
    try {
      const checkpoint = await desk.checkpoint();
      downloadRecord("max-chess-unofficial-audit.json", "application/json", JSON.stringify(checkpoint));
      setFeedback("Audit snapshot downloaded. This copy remains unofficial.");
    } catch {
      setFeedback("The audit snapshot could not be downloaded.");
    }
  }
  const { source, analysis, history, actions, state } = view;
  const { snapshot } = source;
  return <details open>
    <summary>{snapshot.matchId} · {snapshot.status} · {snapshot.outcome?.result} · {snapshot.outcome?.reason}</summary>
    <p>White: {snapshot.seats.w} · Black: {snapshot.seats.b}</p>
    <p>{source.status} · SHA-256 and replay matched · revision {snapshot.version}</p>
    <code>{source.recordId}</code>
    <p>{source.source} · captured {source.recordedAt}</p>
    <ol aria-label="Accepted moves">{snapshot.history.map(move =>
      <li key={move.commandId}>{move.playerId} · {move.san} · {move.commandId}</li>)}</ol>
    <h3>Detached analysis · through ply {analysis.through}</h3>
    <p>{analysis.method} · {analysis.id} · {analysis.createdAt}</p>
    <p>Deterministic counts, not independently verified.</p>
    {(["w", "b"] as const).map(side => {
      const totals = analysis.totals[side];
      return <p key={side}>{snapshot.seats[side]}: {totals.moves} moves · {totals.captures} captures · {totals.checks} checks · {totals.promotions} promotions</p>;
    })}
    <h3>Review · {view.reviewId}</h3>
    <p role="status">{state} · Reviewer: {view.reviewer ?? "assignment pending"}</p>
    {state === "REVIEW_BLOCKED" && <p>Outstanding issue: {history.at(-1)?.reason}</p>}
    <label>Finding or issue <input maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label>
    <div className="battle-controls">{actions.map(action =>
      <button key={action} disabled={!reason.trim()} onClick={() => {
        setFeedback("");
        try {
          setView(desk.submit(view, action, reason));
          setReason("");
        } catch {
          setView(desk.read());
          setFeedback("The case changed. Review the current state before submitting again.");
        }
      }}>{labels[action]}</button>)}</div>
    <div className="battle-controls"><button type="button" disabled={!history.length} onClick={() => void exportAudit()}>
      Download synthetic audit
    </button></div>
    {feedback && <p aria-live="polite">{feedback}</p>}
    <ol aria-label="Review audit">{history.map((entry, index) =>
      <li key={index}>{entry.at} · {entry.action} · {entry.previous} → {entry.next} · {entry.reason}</li>)}</ol>
  </details>;
}
