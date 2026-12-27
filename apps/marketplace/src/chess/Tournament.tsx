import { useState } from "react";
import { competitionRecord, readCompetitionRecord } from "./competitionRecord";
import { downloadRecord } from "./replayArchive";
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
  const [importText, setImportText] = useState("");
  const [importStatus, setImportStatus] = useState("");
  const [importFailed, setImportFailed] = useState(false);
  const record = bracket && competitionRecord(bracket, winners, champion);
  const advances = record?.semifinals.map(match => match.winner) ?? [null, null];
  function start(event: React.FormEvent) {
    event.preventDefault(); const clean = players.map(p => p.trim());
    if (clean.some(p => !p) || new Set(clean.map(p => p.toLocaleLowerCase())).size !== 4) { setError("Enter four different player names."); return; }
    setError(""); setBracket(clean); setWinners([null,null]); setChampion(null);
  }
  function restore(event: React.FormEvent) {
    event.preventDefault();
    try {
      const imported = readCompetitionRecord(importText);
      setPlayers(imported.players);
      setBracket(imported.players);
      setWinners(imported.winners);
      setChampion(imported.champion);
      setError("");
      setImportText("");
      setImportFailed(false);
      setImportStatus("Unofficial bracket restored in this tab.");
    } catch {
      setImportFailed(true);
      setImportStatus("This bracket could not be restored. Check the unofficial export, pairings and results.");
    }
  }
  return <section className="chess-tournament" id="tournament">
    <div className="chess-section-top"><div><span className="chess-kicker">03 / COMPETE</span><h2>The tournament room.</h2><p>Bring four players together. Create a bracket and record each winner as you play.</p></div><span className="chess-tag">LOCAL TOURNAMENT</span></div>
    {!record ? <form className="chess-tournament-form" onSubmit={start}>
      <div className="chess-players">{players.map((player,i) => <label key={i}>PLAYER 0{i+1}<input value={player} maxLength={32} placeholder={`Player ${i+1}`} onChange={e => setPlayers(current => current.map((v,j) => j === i ? e.target.value : v))} /></label>)}</div>
      <div className="chess-form-bottom"><span>Four players · Single elimination · Results entered by you</span><button className="chess-primary" type="submit">Create bracket <span>↗</span></button></div>
      {error && <p className="chess-error" role="alert">{error}</p>}
    </form> : <div className="chess-bracket">
      <div><span className="chess-small-label">SEMIFINALS / SELECT WINNERS</span>{[0,1].map(i => <div className="chess-match" key={i}>{record.semifinals[i].pairing.map(p => <button key={p} type="button" aria-pressed={advances[i] === p} onClick={() => { if (advances[i] === p) return; setWinners(current => current.map((v,j) => j === i ? p : v)); setChampion(null); }}>{p}<span>{advances[i] === p ? "✓" : "→"}</span></button>)}</div>)}</div>
      <div><span className="chess-small-label">FINAL / SELECT WINNER</span><div className="chess-match">{advances.map((p,i) => p ? <button key={p} type="button" disabled={!record.final} aria-pressed={record.final?.winner === p} onClick={() => setChampion(p)}>{p}<span>{record?.final?.winner === p ? "✓" : "→"}</span></button> : <div className="chess-awaiting" key={i}>Awaiting semifinal winner</div>)}</div>{record?.final?.winner && <p className="chess-champion">Champion: {record.final.winner}</p>}</div>
      {record && <button type="button" onClick={() =>
        downloadRecord("max-chess-local-bracket.json", "application/json", JSON.stringify(record, null, 2))
      }>Export unofficial bracket</button>}
      <button type="button" className="chess-reset-bracket" onClick={() => { setBracket(null); setChampion(null); }}>New bracket ↗</button>
    </div>}
    <details>
      <summary>Restore an unofficial bracket</summary>
      <form onSubmit={restore}>
        <p>Paste the JSON from an unofficial bracket export. Restoring it replaces the bracket in this tab.</p>
        <label>Unofficial bracket JSON
          <textarea value={importText} onChange={event => { setImportText(event.currentTarget.value); setImportStatus(""); setImportFailed(false); }}
            maxLength={10000} rows={4} required aria-invalid={importFailed} />
        </label>
        <button type="submit">{record ? "Replace local bracket" : "Restore local bracket"}</button>
        {importStatus && <p role={importFailed ? "alert" : "status"}>{importStatus}</p>}
      </form>
    </details>
    <p className="chess-footnote">This bracket is saved in this browser tab for reload recovery. Online registration, matchmaking and verified results are not connected.</p>
    {(playersFailed || bracketFailed || winnersFailed || championFailed) && <p className="chess-error" role="alert">Browser storage is unavailable or full. The bracket may be lost on reload.</p>}
  </section>;
}
