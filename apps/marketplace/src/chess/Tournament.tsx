import { useState } from "react";
import { useTabDraft } from "../../../pages/src/hooks/useTabDraft";

export function Tournament() {
  const isPlayers = (value: unknown): value is string[] => Array.isArray(value) && value.length === 4 && value.every(v => typeof v === "string" && v.length <= 32);
  const isBracket = (value: unknown): value is string[] | null => value === null || isPlayers(value);
  const isWinners = (value: unknown): value is (string | null)[] => Array.isArray(value) && value.length === 2 && value.every(v => v === null || typeof v === "string");
  const isChampion = (value: unknown): value is string | null => value === null || typeof value === "string";
  const [players, setPlayers, playersFailed] = useTabDraft("marketplace-tab", "chess-tournament-players", ["", "", "", ""], isPlayers);
  const [bracket, setBracket, bracketFailed] = useTabDraft<string[] | null>("marketplace-tab", "chess-tournament-bracket", null, isBracket);
  const [winners, setWinners, winnersFailed] = useTabDraft<(string | null)[]>("marketplace-tab", "chess-tournament-winners", [null, null], isWinners);
  const [champion, setChampion, championFailed] = useTabDraft<string | null>("marketplace-tab", "chess-tournament-champion", null, isChampion);
  const [error, setError] = useState("");
  function start(event: React.FormEvent) {
    event.preventDefault(); const clean = players.map(p => p.trim());
    if (clean.some(p => !p) || new Set(clean.map(p => p.toLocaleLowerCase())).size !== 4) { setError("Enter four different player names."); return; }
    setError(""); setBracket(clean); setWinners([null,null]); setChampion(null);
  }
  return <section className="chess-tournament" id="tournament">
    <div className="chess-section-top"><div><span className="chess-kicker">03 / COMPETE</span><h2>The tournament room.</h2><p>Bring four players together. Create a bracket and record each winner as you play.</p></div><span className="chess-tag">LOCAL TOURNAMENT</span></div>
    {!bracket ? <form className="chess-tournament-form" onSubmit={start}>
      <div className="chess-players">{players.map((player,i) => <label key={i}>PLAYER 0{i+1}<input value={player} maxLength={32} placeholder={`Player ${i+1}`} onChange={e => setPlayers(current => current.map((v,j) => j === i ? e.target.value : v))} /></label>)}</div>
      <div className="chess-form-bottom"><span>Four players · Single elimination · Results entered by you</span><button className="chess-primary" type="submit">Create bracket <span>↗</span></button></div>
      {error && <p className="chess-error" role="alert">{error}</p>}
    </form> : <div className="chess-bracket">
      <div><span className="chess-small-label">SEMIFINALS / SELECT WINNERS</span>{[0,1].map(i => <div className="chess-match" key={i}>{bracket.slice(i*2,i*2+2).map(p => <button key={p} type="button" aria-pressed={winners[i] === p} onClick={() => { setWinners(current => current.map((v,j) => j === i ? p : v)); setChampion(null); }}>{p}<span>{winners[i] === p ? "✓" : "→"}</span></button>)}</div>)}</div>
      <div><span className="chess-small-label">FINAL / SELECT WINNER</span><div className="chess-match">{winners.map((p,i) => p ? <button key={p} type="button" aria-pressed={champion === p} onClick={() => setChampion(p)}>{p}<span>{champion === p ? "✓" : "→"}</span></button> : <div className="chess-awaiting" key={i}>Awaiting semifinal winner</div>)}</div>{champion && <p className="chess-champion">Champion: {champion}</p>}</div>
      <button type="button" className="chess-reset-bracket" onClick={() => { setBracket(null); setChampion(null); }}>New bracket ↗</button>
    </div>}
    <p className="chess-footnote">This bracket is saved in this browser tab for reload recovery. Online registration, matchmaking and verified results are not connected.</p>
    {(playersFailed || bracketFailed || winnersFailed || championFailed) && <p className="chess-error" role="alert">Browser storage is unavailable or full. The bracket may be lost on reload.</p>}
  </section>;
}
