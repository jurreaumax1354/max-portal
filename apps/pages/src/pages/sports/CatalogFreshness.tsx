import { useCatalogFreshness } from "../../hooks/useSports";

function time(value: string | null) {
  if (!value) return "unknown";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : "unknown";
}

export default function CatalogFreshness() {
  const state = useCatalogFreshness();
  return <section className="panel sports-gap" aria-label="Catalog freshness">
    <h2>Catalog freshness</h2>
    <p>Source update and receipt times describe catalog records. Feed health and freshness remain unverified.</p>
    {state.loading && <p>Loading catalog timestamps…</p>}
    {state.error && <p role="status">Catalog timestamps unavailable: {state.error}</p>}
    {state.data && (state.data.leagues.length ? <ul>{state.data.leagues.map(league => <li key={league.leagueId}>
      {league.leagueId.replace("league_", "").toUpperCase()} · {league.games} {league.games === 1 ? "game" : "games"} · source update range {time(league.oldestSourceUpdate)} – {time(league.newestSourceUpdate)} · receipt range {time(league.oldestReceipt)} – {time(league.newestReceipt)} · {league.unknownSource} unknown sources, {league.unknownSourceUpdate} unknown source updates, {league.unknownReceipt} unknown receipts
    </li>)}</ul> : <p>No NFL or NBA catalog records available.</p>)}
  </section>;
}
