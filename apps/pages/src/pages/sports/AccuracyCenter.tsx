import { api } from "../../api/client";
import { useApi } from "../../hooks/useApi";
import { AsyncState } from "../../components/AsyncState";

type Accuracy = { sampleSize: number; spreadSampleSize?: number; winAccuracy: number; spreadAccuracy: number; totalAccuracy: number; confidenceAccuracy: number; meanBrierScore: number; calibrationCurve: Array<{ bucketLabel: string; sampleCount: number; meanPredictedProb: number; observedWinRate: number }> };
function loadAccuracy(signal: AbortSignal): Promise<Accuracy> {
  return api<Accuracy>("/api/sports/accuracy", { signal });
}
type LocalReport = {
  kind: string;
  status?: string; page?: number; pages?: number;
  records: Array<{ id: string; gameId: string | number | null; assessmentId: string | number | null;
    status: string; evidence: string; projection: string; recovery: string; findings: string[];
    missing: string[]; conflicts: string[]; invalid: string[]; incomplete: string[];
    revisions: Array<{ resultId: string | number | null; winCorrect: number | string | null }> }>;
};

// Only an isolated Governor preview supplies this prop. No deployed data loader.
export default function AccuracyCenter({ report }: { report?: LocalReport } = {}) {
  if (report?.kind === "synthetic-reconciliation" && report.status !== undefined && report.status !== "published") {
    return <p role="status">Synthetic reconciliation: {report.status}. No published findings.</p>;
  }
  if (report?.kind === "synthetic-reconciliation") return <section className="panel table-wrap">
    <h1>Private evidence review</h1>
    <p>Synthetic reconciliation · Historical records only{report.status === "published" && ` · Published · Page ${report.page} of ${Math.max(1, report.pages ?? 1)}`}</p>
    <table><thead><tr><th>Game / record</th><th>Evidence</th><th>Findings</th><th>Grade history</th><th>Recovery</th></tr></thead>
      <tbody>{report.records.map((r, index) => <tr key={`${r.id}:${index}`}>
        <td>{r.gameId} / {r.assessmentId ?? r.id}</td>
        <td>{r.status.replaceAll("_", " ")} · {r.evidence === "ABSENT" ? "No evidence recorded" : `Snapshot hash: ${r.evidence}`}</td>
        <td>{[...r.findings, ...r.missing, ...r.conflicts, ...r.invalid, ...r.incomplete].join(", ") || "—"}</td>
        <td>{r.revisions.map(g => `${g.resultId ?? "Unknown result"}: ${g.winCorrect === 1 || g.winCorrect === "1" ? "correct" : g.winCorrect === 0 || g.winCorrect === "0" ? "incorrect" : "unavailable"}`).join(" → ") || "No grade"} · {r.projection}</td>
        <td>{r.recovery.replaceAll("_", " ")}</td>
      </tr>)}</tbody>
    </table>
  </section>;
  return <AccuracyMetrics />;
}

function AccuracyMetrics() {
  const state = useApi(loadAccuracy, 60000);
  const metrics = state.data;
  const percent = (value: number) => metrics?.sampleSize ? `${(value * 100).toFixed(1)}%` : "—";
  return <>
    <div className="page-heading"><div><div className="eyebrow">MAX-SPORTS / MAX-ACCURACY</div><h1>Accuracy center<span className="title-dot">.</span></h1><p>Graded prediction metrics become available after final scores and settlement are recorded.</p></div></div>
    <AsyncState {...state} retry={state.reload} />
    {metrics && <>
      <section className="metrics"><article className="metric"><span className="metric-top">Settled sample</span><strong>{metrics.sampleSize}</strong><span className="metric-detail">graded snapshots</span></article><article className="metric"><span className="metric-top">Win accuracy</span><strong>{percent(metrics.winAccuracy)}</strong><span className="metric-detail">settled games</span></article><article className="metric"><span className="metric-top">Spread accuracy</span><strong>{metrics.spreadSampleSize ? percent(metrics.spreadAccuracy) : "—"}</strong><span className="metric-detail">{metrics.spreadSampleSize ?? 0} graded snapshots</span></article><article className="metric"><span className="metric-top">Total accuracy</span><strong>{percent(metrics.totalAccuracy)}</strong><span className="metric-detail">settled games</span></article><article className="metric"><span className="metric-top">Mean Brier score</span><strong>{metrics.sampleSize ? metrics.meanBrierScore.toFixed(4) : "—"}</strong><span className="metric-detail">lower is better</span></article></section>
      <section className="panel table-wrap"><h2>Calibration curve</h2>{metrics.calibrationCurve.length ? <table><thead><tr><th>Probability bucket</th><th>Samples</th><th>Predicted</th><th>Observed</th></tr></thead><tbody>{metrics.calibrationCurve.map((bin) => <tr key={bin.bucketLabel}><td>{bin.bucketLabel}</td><td>{bin.sampleCount}</td><td>{percent(bin.meanPredictedProb)}</td><td>{percent(bin.observedWinRate)}</td></tr>)}</tbody></table> : <p className="notice">No graded predictions yet. Calibration will appear after prediction snapshots are settled against final scores.</p>}</section>
    </>}
  </>;
}
