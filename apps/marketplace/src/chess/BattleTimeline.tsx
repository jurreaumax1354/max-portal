import { useMemo, useState } from "react";
import type { Color, Move } from "chess.js";
import { describeRoles } from "./careers";
import { archetypes, challenges } from "./archetypes";
import { version, lensOverlap, type Analysis, type Frame } from "./development";
import { careerOf, lensStory, matchEvidence } from "./temporal";

type Props = {
  moves: Move[];
  analysis?: Analysis;
  source: string;
  step: number;
  seek: (ply: number) => void;
  lens: number;
  comparison: number | null;
};
const names: Record<string, string> = {
  p: "Pawn",
  n: "Knight",
  b: "Bishop",
  r: "Rook",
  q: "Queen",
  k: "King",
};
const pieceName = (id: string) => `${id[0] === "w" ? "White" : "Black"} ${names[id[1]]} · ${id.slice(3)}`;
const notation = (e: Frame) => `${e.fullmove}${e.move.color === "w" ? "." : "..."} ${e.move.san}`;

export default function BattleTimeline({ moves, analysis, source, step, seek, lens, comparison }: Props) {
  const game = useMemo(() => analysis ?? matchEvidence(moves, source), [analysis, moves, source]);
  const [chosen, choose] = useState("");
  const [side, setSide] = useState<Color>(game.side);
  const active = game.events[step - 1];
  const origin = game.initial.has(chosen) ? chosen : (active ?? game.events[0]).lineage;
  const career = careerOf(game, origin);
  const overlap = useMemo(
    () =>
      comparison === null || comparison === lens ? null : lensOverlap(game.events, side, lens, comparison),
    [game, side, lens, comparison],
  );
  const { pivot: peak, reversals, volatility } = game;
  const max = Math.max(1, Math.abs(peak.whiteDelta));
  function inspectCareer(ply: number) {
    choose(origin);
    seek(ply);
  }
  function link(e: Frame, jump = seek) {
    return (
      <button key={e.ply} aria-pressed={step === e.ply} onClick={() => jump(e.ply)}>
        {notation(e)}
      </button>
    );
  }
  return (
    <div className="battle-timeline">
      <p className="chess-small-label">
        MAX RENDER / FULL RECORD · {source} · {version}
      </p>
      <h3>Temporal Intelligence</h3>
      <p>
        Weighted pressure change per ply · mint toward White, violet toward Black. Mean absolute swing{" "}
        {volatility.toFixed(2)}. Select a bar to replay.
      </p>
      <div className="pressure-track" role="group" aria-label="Pressure timeline">
        {game.events.map((e) => (
          <button
            key={e.ply}
            title={`${notation(e)} · Δ ${e.whiteDelta}`}
            aria-label={`Ply ${e.ply} ${e.move.san}, change ${e.whiteDelta}`}
            aria-pressed={step === e.ply}
            onClick={() => seek(e.ply)}
          >
            <span
              style={{
                height: `${(Math.abs(e.whiteDelta) / max) * 47}%`,
                [e.whiteDelta >= 0 ? "bottom" : "top"]: "50%",
                background: e.whiteDelta >= 0 ? "#86dfbb" : "#c2a5ff",
              }}
            />
          </button>
        ))}
      </div>
      <div className="battle-controls">
        Largest absolute swing {link(peak)} Δ {peak.whiteDelta} · {reversals.length} immediate direction
        reversals
      </div>
      {active && (
        <div className="battle-commentary">
          <strong>
            {notation(active)} · {active.forcing ? "Capture or check" : "Quiet move"}
          </strong>
          <p>
            Net pressure {Number((active.score - active.whiteDelta).toFixed(2))} → {active.score}.{" "}
            {reversals.includes(active) ? "The pressure shift reversed on this ply." : ""}{" "}
            {active.ply === peak.ply ? "This is the largest swing in this record." : ""} Pressure does not
            measure advantage.
          </p>
          <details>
            <summary>Source positions · ply {step}</summary>
            <code>{active.move.before}</code>
            <br />
            <code>{active.move.after}</code>
          </details>
        </div>
      )}
      <div className="battle-grid">
        <article>
          <h3>Piece Careers</h3>
          <label>
            Track a piece
            <select value={game.initial.has(chosen) ? chosen : ""} onChange={(e) => choose(e.target.value)}>
              <option value="">Follow moving piece</option>
              {Array.from(game.initial.keys(), (id) => (
                <option key={id} value={id}>
                  {pieceName(id)}
                </option>
              ))}
            </select>
          </label>
          <h4>{pieceName(origin)}</h4>
          <p>
            Inferred from geometric coverage and opposed pawns, including pinned pieces. Stationary pieces can
            change roles.
          </p>
          <div className="battle-controls">
            <button onClick={() => inspectCareer(0)}>Origin</button>
            {describeRoles(career.initial.roles)}
          </div>
          {career.longest && (
            <div className="battle-controls">
              Longest unchanged role set · {describeRoles(career.longest.roles)}
              <button onClick={() => inspectCareer(career.longest!.start)}>Ply {career.longest.start}</button>
              {career.longest.end !== career.longest.start && (
                <>
                  through{" "}
                  <button onClick={() => inspectCareer(career.longest!.end)}>Ply {career.longest.end}</button>
                </>
              )}
            </div>
          )}
          <div className="career-log">
            {career.events.map(({ frame, fact, prior, next, gained, lost }) => (
              <div key={frame.ply}>
                <div className="battle-controls">
                  {link(frame, inspectCareer)}
                  {fact} · {prior.square}
                  {next && next.square !== prior.square && ` → ${next.square}`}
                </div>
                {next && (
                  <small>
                    {gained.length ? `Gained ${gained.join(", ")}. ` : ""}
                    {lost.length ? `Lost ${lost.join(", ")}. ` : ""}
                    {!gained.length && !lost.length ? describeRoles(next.roles) : ""} Covered:{" "}
                    {next.targets.join(", ") || "none"}.
                  </small>
                )}
              </div>
            ))}
          </div>
          {!career.events.length && <p>No movement, capture or role change recorded.</p>}
        </article>
        <article>
          <h3>Identity Evolution</h3>
          <label>
            Study side
            <select value={side} onChange={(e) => setSide(e.target.value as Color)}>
              <option value="w">White</option>
              <option value="b">Black</option>
            </select>
          </label>
          <p>
            Choose lenses in Archetype Universe above. Compare the first and last halves of this side’s turns,
            excluding an odd middle turn. Each half needs three turns. These are provisional patterns.
          </p>
          {overlap && comparison !== null && (
            <details>
              <summary>Compare lenses · {overlap.both.length} shared turns</summary>
              {(
                [
                  ["Both lenses", overlap.both],
                  [archetypes[lens][0] + " only", overlap.firstOnly],
                  [archetypes[comparison][0] + " only", overlap.secondOnly],
                  ["Neither lens", overlap.neither],
                ] as const
              ).map(([label, frames]) => (
                <div key={label} className="battle-controls">
                  {label} ({frames.length}) {frames.map((frame) => link(frame))}
                </div>
              ))}
            </details>
          )}
          {Array.from(new Set(comparison === null ? [lens] : [lens, comparison])).map((index) => {
            const story = lensStory(game.events, side, index);
            return (
              <section key={index}>
                <h4>
                  {story.rule.label} · {story.trend}
                </h4>
                <p>
                  {story.rule.method}.{" "}
                  {story.size > 0
                    ? `Early ${story.early}/${story.size} · late ${story.late}/${story.size}.`
                    : "No paired turns yet."}
                </p>
                <details>
                  <summary>Challenge this lens</summary>
                  <p>{challenges[archetypes[index][0]]}</p>
                  {story.support
                    .filter((e) => e.evidence.challengers.length > 0)
                    .map((e) => (
                      <div className="battle-controls" key={e.ply}>
                        {link(e)} The arrival square {e.move.to} was attacked from{" "}
                        {e.evidence.challengers.join(", ")}.
                        {game.events[e.ply] && <>Recorded reply {link(game.events[e.ply])}</>}
                      </div>
                    ))}
                </details>
                <details>
                  <summary>Supporting moves ({story.support.length})</summary>
                  <div className="battle-controls">{story.support.map((e) => link(e))}</div>
                </details>
                <details>
                  <summary>Nonmatching moves ({story.counter.length})</summary>
                  <div className="battle-controls">{story.counter.map((e) => link(e))}</div>
                </details>
              </section>
            );
          })}
        </article>
      </div>
    </div>
  );
}
