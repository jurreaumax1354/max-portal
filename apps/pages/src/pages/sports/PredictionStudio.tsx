import { useState } from "react";
import { api } from "../../api/client";
import { AsyncState } from "../../components/AsyncState";
import { useGamePrediction, useLiveGames, useTeams } from "../../hooks/useSports";

type Prediction = { id?: string; gameId?: string; modelVersion?: string; homeWinProbability?: number; awayWinProbability?: number; projectedSpread?: number; projectedTotal?: number; confidence?: number };
export default function PredictionStudio() {
  const games = useLiveGames();
  const teams = useTeams();
  const names = new Map((teams.data?.teams ?? []).map(team => [team.id, `${team.city} ${team.name}`]));
  const predictions = useGamePrediction();
  const [gameId, setGameId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function generate(event: React.FormEvent) {
    event.preventDefault(); setMessage("");
    if (!gameId.trim()) { setMessage("Choose a game before generating a baseline prediction."); return; }
    setBusy(true);
    try {
      await api("/api/sports/predict", { method: "POST", body: JSON.stringify({ gameId }) });
      setMessage("Prediction snapshot created."); predictions.reload();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to create prediction."); }
    finally { setBusy(false); }
  }
  const rows = (predictions.data?.predictions ?? []) as Prediction[];
  return <>
    <div className="page-heading"><div><div className="eyebrow">MAX-SPORTS / MAX-PREDICT</div><h1>Prediction studio<span className="title-dot">.</span></h1><p>Versioned, synthetic baseline projections for development—not calibrated forecasts.</p></div></div>
    <AsyncState {...predictions} retry={predictions.reload} />
    <section className="panel"><h2>Generate a snapshot</h2><p>Select a catalog game to create a reproducible baseline prediction.</p><form onSubmit={generate} className="sports-form"><label htmlFor="sports-prediction-game">Game</label><select id="sports-prediction-game" value={gameId} onChange={(event) => setGameId(event.target.value)}><option value="">Choose a game…</option>{(games.data?.games ?? []).filter(game => ["league_nfl", "league_nba"].includes(game.leagueId) && game.status.toLowerCase() === "scheduled" && Date.parse(game.gameDate) > Date.now()).map((game) => <option key={game.id} value={game.id}>{names.get(game.awayTeamId) ?? game.awayTeamId} at {names.get(game.homeTeamId) ?? game.homeTeamId}</option>)}</select><button className="primary" disabled={busy || !gameId}>{busy ? "Working…" : "Generate baseline"}</button></form>{message && <p className="notice" role="status">{message}</p>}</section>
    {rows.length > 0 && <section className="panel table-wrap sports-gap"><table><thead><tr><th>Game</th><th>Model</th><th>Home win</th><th>Away win</th><th>Spread</th><th>Total</th><th>Confidence</th></tr></thead><tbody>{rows.map((row, index) => <tr key={row.id ?? `${row.gameId}-${index}`}><td>{row.gameId ?? "—"}</td><td>{row.modelVersion ?? "—"}</td><td>{row.homeWinProbability == null ? "—" : `${(row.homeWinProbability * 100).toFixed(1)}%`}</td><td>{row.awayWinProbability == null ? "—" : `${(row.awayWinProbability * 100).toFixed(1)}%`}</td><td>{row.projectedSpread ?? "—"}</td><td>{row.projectedTotal ?? "—"}</td><td>{row.confidence == null ? "—" : `${(row.confidence * 100).toFixed(0)}%`}</td></tr>)}</tbody></table></section>}
  </>;
}
