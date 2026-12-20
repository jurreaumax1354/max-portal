import { useState } from "react";
import { api } from "../../api/client";
import { useApi } from "../../hooks/useApi";
import { useGovernor } from "../../layouts/GovernorLayout";
import "./sports-observations.css";
import { useTabDraft } from "../../hooks/useTabDraft";

interface Observation {
  id: string; league: string; gameDate: string; homeTeam: string; awayTeam: string;
  homeScore: number; awayScore: number; sourceUrl: string; recordedAt: string;
}
type Form = { league: string; gameDate: string; homeTeam: string; awayTeam: string; homeScore: string; awayScore: string; sourceUrl: string };
const empty: Form = { league: "NFL", gameDate: "", homeTeam: "", awayTeam: "", homeScore: "", awayScore: "", sourceUrl: "" };
const load = (signal: AbortSignal) => api<{ items: Observation[] }>("/api/sports/observations", { signal });

export function SportsObservations({ readOnly = false }: { readOnly?: boolean } = {}) {
  const { role, actorId } = useGovernor();
  const data = useApi(load);
  const validForm = (value: unknown): value is Form => !!value && typeof value === "object" && Object.keys(empty).every(key => typeof (value as Record<string, unknown>)[key] === "string");
  const [form, setForm, formFailed] = useTabDraft(`staff:${actorId}`, "sports-observation-form", empty, validForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const isKey = (value: unknown): value is string | null => value === null || (typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value));
  const [key, setKey, keyFailed] = useTabDraft<string | null>(`staff:${actorId}`, "sports-observation-key", null, isKey);
  function change(field: keyof Form, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setKey(null);
    setError("");
    setNotice("");
  }
  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    const requestKey = key ?? crypto.randomUUID();
    setKey(requestKey);
    try {
      const result = await api<{ observation: Observation; replayed: boolean }>("/api/sports/observations", {
        method: "POST", headers: { "Idempotency-Key": requestKey },
        body: JSON.stringify({ ...form, homeScore: Number(form.homeScore), awayScore: Number(form.awayScore) }),
      });
      setNotice(result.replayed ? "Existing record recovered." : "Game recorded.");
      setForm(empty);
      setKey(null);
      data.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to record the game.");
    } finally { setBusy(false); }
  }

  return <section className="panel sports-observations" aria-labelledby="sports-observations-title">
    <div className="eyebrow">MAX-SPORTS · GAME RECORDS</div>
    <h2 id="sports-observations-title">Sourced game records</h2>
    <p>Keep final scores with a source reference. Entries are manually reported and not independently verified.</p>
    {!readOnly && role === "Governor" && <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <fieldset disabled={busy} className="sports-observations__fields">
        <label>League<select value={form.league} onChange={(event) => change("league", event.target.value)}>{["NFL", "NBA", "MLB", "NHL", "SOCCER"].map((league) => <option key={league}>{league}</option>)}</select></label>
        <label>Game date<input type="date" required value={form.gameDate} onChange={(event) => change("gameDate", event.target.value)} /></label>
        <label>Home team<input required maxLength={80} value={form.homeTeam} onChange={(event) => change("homeTeam", event.target.value)} /></label>
        <label>Away team<input required maxLength={80} value={form.awayTeam} onChange={(event) => change("awayTeam", event.target.value)} /></label>
        <label>Home score<input type="number" min="0" max="999" step="1" required value={form.homeScore} onChange={(event) => change("homeScore", event.target.value)} /></label>
        <label>Away score<input type="number" min="0" max="999" step="1" required value={form.awayScore} onChange={(event) => change("awayScore", event.target.value)} /></label>
        <label className="sports-observations__source">Source URL<input type="url" required maxLength={500} placeholder="https://example.com/game" value={form.sourceUrl} onChange={(event) => change("sourceUrl", event.target.value)} /><small>Public HTTPS link without query or fragment; do not enter private links.</small></label>
      </fieldset>
      <button className="primary" type="submit" disabled={busy}>{busy ? "Recording…" : "Record final score"}</button>
    </form>}
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {(formFailed || keyFailed) && <p role="alert">Draft recovery is unavailable in this browser. Check recorded games before retrying after a reload.</p>}
    <div className="sports-observations__history"><h3>Your game records</h3><p>Up to 25 games, ordered by game date. Visible only to your staff identity.</p>
      {data.loading && <p role="status">Loading game records…</p>}
      {data.error && <p role="alert">Unable to load game records: {data.error} <button type="button" onClick={data.reload}>Try again</button></p>}
      {data.data && data.data.items.length === 0 && <p>No games recorded yet.</p>}
      {data.data && data.data.items.length > 0 && <div className="table-wrap"><table><thead><tr><th>Game</th><th>Final</th><th>Date</th><th>Source</th></tr></thead><tbody>
        {data.data.items.map((item) => <tr key={item.id}><td>{item.league}: {item.awayTeam} at {item.homeTeam}</td><td>{item.awayScore}–{item.homeScore}</td><td>{item.gameDate}</td><td><a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">Source ↗</a></td></tr>)}
      </tbody></table></div>}
    </div>
  </section>;
}
