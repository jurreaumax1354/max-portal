import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { direct } from "./director";
import { renderEvidence } from "./renderEvidence";
import EvidenceLedger from "./EvidenceLedger";
import ReplayFacts from "./ReplayFacts";
import { downloadRecord, replayPgn } from "./replayArchive";
import type { AnalysisEvent } from "./events";

const layers = [
  "All moves",
  "Phase changes",
  "Checks & captures",
  "Role shifts",
  "Opportunities",
  "Candidate pivots",
] as const;
const symbols = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };
const x = (square: string) => (square.charCodeAt(0) - 97) * 40 + 20;
const y = (square: string) => (8 - Number(square[1])) * 40 + 20;

export default function RenderDesk({
  events,
  step,
  seek,
}: {
  events: AnalysisEvent[];
  step: number;
  seek: (ply: number) => void;
}) {
  const film = useMemo(() => direct(events), [events]);
  const [layer, setLayer] = useState<(typeof layers)[number]>("All moves");
  const [archiveError, setArchiveError] = useState("");
  const [trail, setTrail] = useState<"recent" | "career" | "single">("recent");
  const active = film[step - 1];
  const reel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Follow playback horizontally without moving the page away from the Arena.
    const strip = reel.current;
    const button = strip?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!strip || !button) return;
    const bounds = strip.getBoundingClientRect();
    const item = button.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right)
      strip.scrollLeft += item.left - bounds.left + (item.width - bounds.width) / 2;
  }, [step, layer, film]);
  if (!film.length) return null;
  const entries = film.filter((e) => {
    switch (layer) {
      case "Phase changes":
        return e.transition;
      case "Checks & captures":
        return e.check || e.captured;
      case "Role shifts":
        return e.transformations > 0;
      case "Opportunities":
        return e.attacks.length > 0;
      case "Candidate pivots":
        return e.pivot;
      default:
        return true;
    }
  });
  const visible = film.slice(0, step);
  const paths =
    trail === "career"
      ? visible.filter(
          (e) => e.lineage === active?.lineage || e.rook === active?.lineage,
        )
      : visible.slice(trail === "recent" ? -5 : -1);
  const frame = new Chess(active?.after ?? film[0].before);
  const max = Math.max(1, ...film.map((e) => Math.abs(e.delta)));
  function downloadReplay() {
    setArchiveError("");
    try {
      const pgn = replayPgn(events);
      if (pgn) downloadRecord("max-chess-replay.pgn", "application/x-chess-pgn", pgn);
    } catch {
      setArchiveError("The replay could not be rebuilt from this move record.");
    }
  }
  async function downloadAnalysis() {
    setArchiveError("");
    try {
      const record = await renderEvidence(film, step);
      downloadRecord("max-chess-evidence.json", "application/json", JSON.stringify(record, null, 2));
    } catch {
      setArchiveError("The analysis export could not be prepared.");
    }
  }
  return (
    <section className="render-desk" aria-label="MAX Render">
      <div>
        <span className="chess-small-label">MAX RENDER / MOVE TRAILS</span>
        <svg
          viewBox="0 0 320 320"
          role="img"
          aria-label={
            active
              ? `Board after ${active.san}, ${active.from} to ${active.to}`
              : "Starting board"
          }
        >
          {frame
            .board()
            .flat()
            .map((p, i) => (
              <g
                key={i}
                transform={`translate(${(i % 8) * 40} ${Math.floor(i / 8) * 40})`}
              >
                <rect
                  width="40"
                  height="40"
                  fill={(i + Math.floor(i / 8)) % 2 ? "#253e37" : "#56746a"}
                />
                {p && (
                  <text
                    x="20"
                    y="30"
                    textAnchor="middle"
                    fontFamily="Georgia, serif"
                    fontSize="29"
                    fill={p.color === "w" ? "#fff6df" : "#101918"}
                    stroke={p.color === "w" ? "#192921" : "#e7d7b2"}
                    strokeWidth="0.55"
                  >
                    {symbols[p.type]}
                  </text>
                )}
              </g>
            ))}
          {paths.map((e, i) => {
            const rook =
              trail === "career" && e.rook === active?.lineage && !!e.rook;
            const from = rook
              ? `${e.to[0] === "g" ? "h" : "a"}${e.from[1]}`
              : e.from;
            const to = rook
              ? `${e.to[0] === "g" ? "f" : "d"}${e.from[1]}`
              : e.to;
            return (
              <g
                key={e.ply}
                opacity={0.35 + (0.65 * (i + 1)) / paths.length}
                stroke={e.color === "w" ? "#92ffe1" : "#e5b1ff"}
                fill="none"
              >
                <path
                  d={`M${x(from)} ${y(from)} L${x(to)} ${y(to)}`}
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <circle
                  cx={x(to)}
                  cy={y(to)}
                  r={e.ply === step ? 17 : 6}
                  strokeWidth="3"
                />
              </g>
            );
          })}
        </svg>
        <label>
          Draw paths
          <select
            value={trail}
            onChange={(e) => setTrail(e.target.value as typeof trail)}
          >
            <option value="recent">Last five moves</option>
            <option value="career">Moving piece’s career</option>
            <option value="single">Current move</option>
          </select>
        </label>
      </div>
      <div>
        <h3>Follow the exchange</h3>
        <p>
          Paths show the moving side. Bars show which side gained pressure: mint for White, lilac for Black. The chart measures change in
          weighted pressure, not winning chances.
        </p>
        <label>
          Show moments
          <select
            value={layer}
            onChange={(e) => setLayer(e.target.value as typeof layer)}
          >
            {layers.map((label) => (
              <option key={label}>{label}</option>
            ))}
          </select>
        </label>
        {!entries.length && <p>No matching moments. Try another layer.</p>}
        <div ref={reel} className="render-reel" role="group" aria-label="Replay moments">
          {entries.map((e) => (
            <button
              key={e.ply}
              title={`${e.phase} · ${e.san} · Δ ${e.delta}`}
              aria-label={`Show ply ${e.ply}, ${e.san}, pressure change ${e.delta}`}
              aria-pressed={e.ply === step}
              onClick={() => seek(e.ply)}
            >
              <span
                style={{
                  height: `${(Math.abs(e.delta) / max) * 31}%`,
                  [e.delta >= 0 ? "bottom" : "top"]: "50%",
                  background: e.delta >= 0 ? "#94e6cc" : "#d6a8ff",
                }}
              />
              {e.ply}
            </button>
          ))}
        </div>
        <div className="battle-controls">
          {film
            .filter((e) => e.transition)
            .map((e) => (
              <button key={e.ply} onClick={() => seek(e.ply)}>
                From {e.ply} · {e.phase}
              </button>
            ))}
        </div>
        {active && (
          <div className="render-caption" aria-live="polite">
            <strong>
              Heuristic phase · {active.phase} / ply {step}
            </strong>
            <p>Narrative · {active.caption}</p>
            <p>
              Calculated · Pressure Δ {active.delta} · King-ring danger Δ{" "}
              {-active.relief} for the mover.
            </p>
            {active.reply && (
              <p>
                {active.reply.kind} · {active.reply.text}{" "}
                {active.reply.counterevidence}
              </p>
            )}
            {active.reply && film[step] && (
              <div className="battle-controls">
                <button onClick={() => seek(step + 1)}>
                  Inspect reply · {film[step].san}
                </button>
                {film[step + 1] && (
                  <button onClick={() => seek(step + 2)}>
                    Inspect follow-up · {film[step + 1].san}
                  </button>
                )}
              </div>
            )}
            {active.pivot && (
              <p>
                Candidate pivot · Check the next exchange before drawing
                conclusions.
              </p>
            )}
          </div>
        )}
        {active && <EvidenceLedger observations={active.observations} ply={step} />}
        <ReplayFacts events={events} ply={step} />
        <details>
          <summary>How moments are selected</summary>
          <p>
            Phase estimates use remaining pieces, home-rank development and
            recent exchanges. A new phase needs two consecutive observations. A
            pivot flags mate or a material swing of at least three points
            alongside check or a five-unit pressure swing and two role changes.
            Missing replies stay unknown. These rules do not prove a forced
            outcome.
          </p>
        </details>
        <div className="battle-controls">
          <button onClick={() => void downloadAnalysis()}>Download analysis JSON</button>
          <button onClick={downloadReplay}>Download anonymous replay PGN</button>
        </div>
        <p className="chess-footnote">Both downloads include the full move record. Replay PGN includes any result derivable from the board.</p>
        {archiveError && <p role="alert">{archiveError}</p>}
      </div>
    </section>
  );
}
