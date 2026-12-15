import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import { AsyncState } from "../../components/AsyncState";
import { useLiveGames, useSimulation, useTeams } from "../../hooks/useSports";

type Simulation = { algorithmVersion?: string | null; id?: string; gameId?: string; runs?: number; seed?: number; homeWinProbability?: number; projectedSpread?: number; projectedTotal?: number; projectedHomeScore?: number; projectedAwayScore?: number; scoreVariance?: number | null; confidence?: number | null; createdAt?: string };
export default function SimulationStudio() {
  const games = useLiveGames();
  const teams = useTeams();
  const names = new Map((teams.data?.teams ?? []).map(team => [team.id, `${team.city} ${team.name}`]));
  const simulations = useSimulation();
  const [params] = useSearchParams();
  const requestedGame = params.get("game") ?? "";
  const [selection, setSelection] = useState<string | null>(null);
  const eligibleGames = (games.data?.games ?? []).filter(game => ["league_nfl", "league_nba"].includes(game.leagueId));
  const selectedId = selection ?? requestedGame;
  const gameId = eligibleGames.some(game => game.id === selectedId) ? selectedId : "";
  useEffect(() => { setSelection(null); }, [requestedGame]);
  const [seed, setSeed] = useState("");
  const [runs, setRuns] = useState(10000);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function run(event: React.FormEvent) {
    event.preventDefault(); setMessage("");
    if (!gameId.trim() || !Number.isInteger(runs) || runs < 1 || runs > 25000) { setMessage("Choose a game and enter 1–25,000 simulation runs."); return; }
    const replaySeed = seed === "" ? Math.floor(Date.now() / 1000) : Number(seed);
    if (!Number.isInteger(replaySeed) || replaySeed < 0 || replaySeed > 2147483647) {
      setMessage("Enter an integer seed from 0 to 2147483647."); return;
    }
    setBusy(true);
    try {
      await api("/api/sports/simulate", { method: "POST", body: JSON.stringify({ gameId, runs, seed: replaySeed }) });
      setMessage(`Simulation stored. Seed ${replaySeed} · ${runs} runs · ${gameId}`); simulations.reload();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to run simulation."); }
    finally { setBusy(false); }
  }
  const rows = (simulations.data?.simulations ?? []) as Simulation[];
  return <>
    <div className="page-heading"><div><div className="eyebrow">MAX-SPORTS / MAX-SIM</div><h1>Simulation studio<span className="title-dot">.</span></h1><p>Run a seeded Monte Carlo baseline and retain its replay inputs.</p></div></div>
    <AsyncState {...simulations} retry={simulations.reload} />
    <section className="panel"><h2>Run a game simulation</h2><p>Bounded to 25,000 runs. Baseline output is synthetic and is not a calibrated forecast.</p>{games.data && requestedGame && selection === null && !gameId && <p role="status">This game is unavailable in the current NFL/NBA catalog. Choose another game.</p>}<form onSubmit={run} className="sports-form"><label htmlFor="sports-simulation-game">Game</label><select id="sports-simulation-game" value={gameId} onChange={(event) => setSelection(event.target.value)}><option value="">Choose a game…</option>{eligibleGames.map((game) => <option key={game.id} value={game.id}>{names.get(game.awayTeamId) ?? game.awayTeamId} at {names.get(game.homeTeamId) ?? game.homeTeamId}</option>)}</select><label htmlFor="sports-simulation-runs">Runs</label><input id="sports-simulation-runs" type="number" min={1} max={25000} value={runs} onChange={(event) => setRuns(Number(event.target.value))} /><label htmlFor="sports-simulation-seed">Replay seed (optional)</label><input id="sports-simulation-seed" type="number" min={0} max={2147483647} placeholder="Automatic" value={seed} onChange={e => setSeed(e.target.value)} /><button className="primary" disabled={busy || !gameId}>{busy ? "Simulating…" : "Run simulation"}</button></form>{message && <p className="notice" role="status">{message}</p>}</section>
    {rows.length > 0 && <section className="panel table-wrap sports-gap"><table><thead><tr><th>Game</th><th>Runs</th><th>Seed</th><th>Algorithm</th><th>Home win</th><th>Expected home–away</th><th>Margin variance</th><th>Confidence</th><th>Spread</th><th>Total</th></tr></thead><tbody>{rows.map((row, index) => <tr key={row.id ?? `${row.gameId}-${index}`}><td>{row.gameId ?? "—"}</td><td>{row.runs ?? "—"}</td><td>{row.seed ?? "—"}</td><td>{row.algorithmVersion ?? "Unknown"}</td><td>{row.homeWinProbability == null ? "—" : `${(row.homeWinProbability * 100).toFixed(1)}%`}</td><td>{row.projectedHomeScore ?? "—"}–{row.projectedAwayScore ?? "—"}</td><td>{row.scoreVariance ?? "—"}</td><td>{row.confidence == null ? "—" : `${(row.confidence * 100).toFixed(0)}%`}</td><td>{row.projectedSpread ?? "—"}</td><td>{row.projectedTotal ?? "—"}</td></tr>)}</tbody></table></section>}
  </>;
}
