import { api } from "../../api/client";
import { useApi } from "../../hooks/useApi";
import { AsyncState } from "../../components/AsyncState";

type Accuracy = { sampleSize: number; spreadSampleSize?: number; winAccuracy: number; spreadAccuracy: number; totalAccuracy: number; confidenceAccuracy: number; meanBrierScore: number; calibrationCurve: Array<{ bucketLabel: string; sampleCount: number; meanPredictedProb: number; observedWinRate: number }> };
function loadAccuracy(signal: AbortSignal): Promise<Accuracy> {
  return api<Accuracy>("/api/sports/accuracy", { signal });
}
export default function AccuracyCenter() {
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
