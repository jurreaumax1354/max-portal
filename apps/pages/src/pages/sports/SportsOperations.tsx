import { api } from "../../api/client";
import { AsyncState } from "../../components/AsyncState";
import { useApi } from "../../hooks/useApi";

type Snapshot = { generatedAt: string; simulations: { total: number; recent: number; averageRuns: number }; predictions: { total: number; active: number }; pendingFinalGames: number; accuracy: { sampleSize: number; winAccuracy: number | null; meanBrierScore: number | null }; providers: Array<{ league: string; state: string; games: number; teams: number; injuries: number }>; icvStatus: string };
const load = (signal: AbortSignal) => api<Snapshot>("/api/sports/operations", { signal });
export default function SportsOperations() {
  const state = useApi(load, 60_000);
  const data = state.data;
  return <>
    <div className="page-heading"><div><div className="eyebrow">MAX-SPORTS / OPERATIONS</div><h1>Sports mission control<span className="title-dot">.</span></h1><p>Catalog activity and provider configuration for NFL and NBA.</p></div></div>
    <section className="panel sports-gap"><h2>Readiness: NO-GO</h2><p>Live forecasting and production release require a verified licensed feed, approved measurement rules, independent model evaluation, and operational review. Catalog entries alone do not establish freshness. The existing 55% baseline is uncalibrated.</p></section>
    <AsyncState {...state} retry={state.reload} />
    {data && <>
      <section className="metrics"><article className="metric"><span className="metric-top">Simulations</span><strong>{data.simulations.total}</strong><span className="metric-detail">{data.simulations.recent} in 24 hours</span></article><article className="metric"><span className="metric-top">Prediction snapshots</span><strong>{data.predictions.total}</strong><span className="metric-detail">{data.predictions.active} active</span></article><article className="metric"><span className="metric-top">Final games awaiting grading</span><strong>{data.pendingFinalGames}</strong></article><article className="metric"><span className="metric-top">Win accuracy</span><strong>{data.accuracy.winAccuracy == null ? "—" : `${(data.accuracy.winAccuracy * 100).toFixed(1)}%`}</strong><span className="metric-detail">{data.accuracy.sampleSize} graded snapshots</span></article></section>
      <section className="panel table-wrap"><h2>Providers</h2><p>Configuration does not verify feed health or freshness.</p><table><thead><tr><th>League</th><th>Configuration</th><th>Games</th><th>Teams</th><th>Injuries</th></tr></thead><tbody>{data.providers.map(provider => <tr key={provider.league}><td>{provider.league}</td><td>{provider.state}</td><td>{provider.games}</td><td>{provider.teams}</td><td>{provider.injuries}</td></tr>)}</tbody></table></section>
      <section className="panel sports-gap"><h2>ICV coordination</h2><p>Specialized sports ICVs are {data.icvStatus}; BEEMAX currently uses the sports command service. Provider health monitoring is not configured.</p><p>Snapshot generated {new Date(data.generatedAt).toLocaleString()}.</p></section>
    </>}
  </>;
}
