import { lazy, memo, Suspense, useEffect, useMemo, useState } from "react";
import { Chess, type Move } from "chess.js";
import { archetypes } from "./archetypes";
import { navigateSquares } from "./SquareBoard";
import { defaultAppearance } from "./visuals/presets";
import Competitive from "./Competitive";
import RenderDesk from "./RenderDesk";
import { buildEvents } from "./events";
import BattleTimeline from "./BattleTimeline";
import type { Analysis } from "./development";
import { gameStatus, flagship, flagshipMoves, pieceCareer, pressureShift } from "./battle";

type Props = { active?: boolean; inspectionTitle?: string; arenaStatus?: string; manualSeek?: number; analysis?: Analysis; reviewNumber?: number; fen: string; moves: Move[]; ply: number; replay: boolean; onSeek: (ply: number) => void };
const glyphs: Record<string, string> = {
  K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙",
  k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟",
};
const ReplayBoard = lazy(() => import("./ChessScene"));
const ignoreSquare = () => {};
const positive = (value: number) => value > 0 ? `+${value.toFixed(2)}` : value.toFixed(2);

function BattleStudio({ active = true, inspectionTitle, arenaStatus, manualSeek, analysis, reviewNumber, fen, moves, ply, replay, onSeek }: Props) {
  const [lens, setLens] = useState(0);
  const [comparison, setComparison] = useState<number | null>(null);
  const [inspect, setInspect] = useState("e4");
  const [match, setMatch] = useState<"arena" | "showcase">("arena");
  const [demoPly, setDemoPly] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [speed, setSpeed] = useState(1250);
  const [playing, setPlaying] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [appearance, setAppearance] = useState(defaultAppearance);
  useEffect(() => { setPlaying(false); setMatch("arena"); }, [manualSeek]);
  useEffect(() => { if (!active) setPlaying(false); }, [active]);
  const demo = useMemo(flagshipMoves, []);
  const showcase = match === "showcase";
  const sequence = showcase ? demo : moves;
  const [arenaId] = useState(() => crypto.randomUUID());
  const events = useMemo(() => !showcase && analysis ? analysis.events.map(event => event.evidence) : buildEvents(sequence, showcase ? "Flagship" : arenaId), [sequence, showcase, analysis, arenaId]);
  const step = showcase ? demoPly : ply;
  const seek = showcase ? setDemoPly : onSeek;
  useEffect(() => {
    if (!playing || !active) return;
    if ((!showcase && !replay) || step >= sequence.length) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => seek(step + 1), speed);
    return () => window.clearTimeout(timer);
  }, [active, playing, showcase, replay, step, seek, sequence.length, speed]);

  function jump(next: number) {
    setPlaying(false);
    seek(next);
  }

  const highlights = sequence.flatMap((entry, i) => entry.captured || /[+#]$/.test(entry.san) ? [{ ply: i + 1, san: entry.san }] : []);
  const move = sequence[step - 1];
  const current = showcase ? move?.after ?? demo[0].before : fen;
  const frame = useMemo(() => {
    if (!showcase && !analysis) return new Chess(current);
    const replayBoard = new Chess(sequence[0].before);
    for (const entry of sequence.slice(0, step)) replayBoard.move(entry.san);
    return replayBoard;
  }, [analysis, showcase, current, sequence, step]);
  const shift = useMemo(() => pressureShift(move?.before ?? current, current), [move, current]);
  const focused = shift.squares.find(item => item.square === inspect)!;
  const career = pieceCareer(sequence, step);
  const [name, geometry, pressure, signature, transformation, evidence] = archetypes[lens];
  const isolated = reviewNumber !== undefined || !!inspectionTitle;
  return <section className="battle-studio" aria-label={inspectionTitle ? "Staff match inspection" : reviewNumber ? "Review replay" : "MAX-CHESS Battle Studio"}>
    <div className="battle-header"><span className="chess-small-label">MAX RENDER / MATCH DESK</span><h2>{inspectionTitle ?? (reviewNumber ? `Review · Game ${reviewNumber}` : "Experience the battle.")}</h2>
      {!isolated && <div className="battle-controls" role="group" aria-label="Match source">
        <button aria-pressed={!showcase} onClick={() => { setPlaying(false); setMatch("arena"); }}>Arena match</button>
        <button aria-pressed={showcase} onClick={() => { setPlaying(false); setMatch("showcase"); }}>Tiger vs Monkey</button>
      </div>}
      {!isolated && <a href="#development">Player development · compare review games</a>}
    </div>
    {sequence.length > 0 && <div className="battle-controls">
      <button type="button" aria-expanded={showBoard} onClick={() => setShowBoard(open => !open)}>
        {showBoard ? "Hide replay board" : "Open 3D replay board"}
      </button>
    </div>}
    {showBoard && sequence.length > 0 && <section className="chess-replay-stage" aria-label="Read-only replay board">
      <p className="chess-small-label">{showcase ? `${flagship.white} vs ${flagship.black}` : inspectionTitle ?? "Recorded match"} · {step} / {sequence.length}{move ? ` · ${move.san}` : ""}</p>
      <Suspense fallback={<p role="status">Opening replay board…</p>}>
        <ReplayBoard key={match} game={frame} last={move} selected={null} moves={[]} flipped={false} onSquare={ignoreSquare} readOnly appearance={appearance} onAppearanceChange={setAppearance} />
      </Suspense>
    </section>}
    <div className="battle-grid">
      <article>
        <span className="chess-small-label">{inspectionTitle ? "STAFF / READ ONLY" : reviewNumber ? "REVIEW / ISOLATED REPLAY" : showcase ? "FLAGSHIP / SYNTHETIC MATCH" : replay ? "ARENA / REPLAY" : "ARENA / LIVE POSITION"}</span>
        <h3>{showcase ? `${flagship.white} vs ${flagship.black}` : "Match timeline"}</h3>
        <p>{showcase ? "A central pawn strike meets a knight-led counter. This curated example leaves your Arena game untouched." : "Inspect a moment without changing the live game."}</p>
        <label className="battle-range">Replay ply {step} / {sequence.length}
          <input type="range" min={0} max={sequence.length} step={1} value={step} disabled={!sequence.length}
            onChange={event => jump(event.currentTarget.valueAsNumber)} />
        </label>
        <div className="battle-controls">
          <button disabled={step === 0} onClick={() => jump(step - 1)}>Previous move</button>
          <button disabled={step === sequence.length} onClick={() => jump(step + 1)}>Next move</button>
          <button disabled={!sequence.length} onClick={() => {
            if (!playing && step === sequence.length) seek(0);
            setPlaying(!playing);
          }}>{playing ? "Pause sequence" : "Play sequence"}</button>
        </div>
        <label>Replay speed<select value={speed} onChange={e => setSpeed(Number(e.target.value))}>
          <option value={2500}>Slow · 0.5×</option><option value={1250}>Standard · 1×</option><option value={625}>Fast · 2×</option>
        </select></label>
        {highlights.length > 0 && <div className="battle-controls battle-highlights" role="group" aria-label="Captures and checks">
          {highlights.map(event => <button key={event.ply} aria-pressed={event.ply === step}
            onClick={() => jump(event.ply)}>{event.ply} · {event.san}</button>)}
        </div>}
        <h4>Verified chess facts</h4>
        <p aria-live="polite">{move ? `Ply ${step}: ${move.san} · ${move.from} → ${move.to}${move.captured ? " · Capture" : ""}${move.promotion ? " · Promotion" : ""}. ` : "Starting position. "}
          {showcase || !arenaStatus ? gameStatus(frame) : arenaStatus}</p>
        {career.length > 0 && <p>Moving piece’s route: {career.join(" → ")}</p>}
      </article>
      <article>
        <span className="chess-small-label">MAX INTELLIGENCE / CALCULATED METRICS</span>
        <h3>Pressure in motion</h3>
        <p>Mint favors White; violet favors Black. Each tile shows the change in weighted attacks from the preceding position.</p>
        <div className="battle-map" role="group" aria-label="Pressure change by square" onKeyDown={navigateSquares}>
          {frame.board().flatMap((rank, y) => rank.map((piece, x) => {
            const square = `${"abcdefgh"[x]}${8 - y}`;
            const delta = shift.squares.find(item => item.square === square)?.delta ?? 0;
            return <button type="button" key={square} tabIndex={inspect === square ? 0 : -1} onFocus={() => setInspect(square)} onClick={() => setInspect(square)} aria-pressed={inspect === square} className={delta > 0 ? "toward-white" : delta < 0 ? "toward-black" : ""}
              title={`${square}: ${positive(delta)}`} aria-label={`${square}: ${positive(delta)}${piece ? `, ${piece.color === "w" ? "white" : "black"} ${piece.type}` : ""}`}>
              {piece ? (piece.color === "w" ? glyphs[piece.type.toUpperCase()] : glyphs[piece.type]) : "·"}
            </button>;
          }))}
        </div>
        <p aria-live="polite">{inspect}: {positive(focused.delta)} · Current weighted attacks: White {focused.whitePressure.toFixed(2)}, Black {focused.blackPressure.toFixed(2)}.</p>
        <p>{shift.largest.length ? shift.largest.map(item => `${item.square} ${positive(item.delta)}`).join(" · ") : "No pressure change."}</p>
        <p>King ring attacks · White {shift.prior.kingRingTension.white} → {shift.current.kingRingTension.white} · Black {shift.prior.kingRingTension.black} → {shift.current.kingRingTension.black}</p>
        <h4>Experimental interpretation</h4>
        <p>{shift.largest[0] ? `${shift.largest[0].square} changed most in this frame. Inspect the next few plies to see whether this shift persists or reverses.` : "Step through moves to look for a change that persists."} These metrics do not measure advantage or predict a winner.</p>
      </article>
      <article>
        <span className="chess-small-label">ARCHETYPE UNIVERSE / HYPOTHESES</span>
        <h3>Discover movement identity</h3>
        <label>Choose an archetype <select value={lens} onChange={event => setLens(Number(event.currentTarget.value))}>
          {archetypes.map(([label], i) => <option key={label} value={i}>{label}</option>)}
        </select></label>
        <h4>{name}</h4>
        <dl>
          <dt>Movement geometry</dt><dd>{geometry}</dd>
          <dt>Pressure and volatility</dt><dd>{pressure}</dd>
          <dt>Signature and tradeoff</dt><dd>{signature}</dd>
          <dt>Possible transformation</dt><dd>{transformation}</dd>
          <dt>Evidence to look for</dt><dd>{evidence}</dd>
        </dl>
        <label>Compare another lens <select value={comparison ?? ""} onChange={event => setComparison(event.currentTarget.value === "" ? null : Number(event.currentTarget.value))}>
          <option value="">None</option>
          {archetypes.map(([label], i) => <option key={label} value={i}>{label}</option>)}
        </select></label>
        {comparison !== null && <p><strong>{archetypes[comparison][0]}:</strong> {archetypes[comparison][1]}. {archetypes[comparison][5]}</p>}
        <p>Lenses may overlap or be ruled out. No lens classifies a player.</p>
        <details className="flow-evidence">
          <summary>Archetype source and scope</summary>
          <p>{name} appears in the repository’s editorial archetype catalogue. Its account-held origin and canonical status have yet to be verified.</p>
          <p>Tiger versus Monkey is a synthetic showcase. The lens and comparison never change the board or its rules.</p>
        </details>
      </article>
    </div>
    <RenderDesk events={events} step={step} seek={jump} />
    <Competitive key={`competitive-${match}`} events={events} step={step} seek={jump} />
    <div className="battle-controls"><button disabled={!sequence.length} aria-expanded={expanded && !!sequence.length} onClick={() => setExpanded(!expanded)}>
      {expanded && sequence.length ? "Hide" : "Explore"} Piece Careers · Temporal Intelligence · Identity Evolution
    </button></div>
    {expanded && !!sequence.length && <BattleTimeline key={match} moves={sequence} analysis={analysis} source={inspectionTitle ?? (showcase ? "Flagship" : reviewNumber ? `Game ${reviewNumber}` : "Arena")} step={step} seek={jump} lens={lens} comparison={comparison} />}
  </section>;
}

export default memo(BattleStudio);
