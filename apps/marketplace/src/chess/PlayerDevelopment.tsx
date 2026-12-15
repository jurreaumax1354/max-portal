import { useMemo, useState } from "react";
import { Chess } from "chess.js";
import { archetypes, challenges } from "./archetypes";
import "./development.css";
import { describeRoles as roleText } from "./careers";
import { careerOf } from "./temporal";
import BattleStudio from "./BattleStudio";
import OpponentStudy from "./OpponentStudy";
import {
  analyze,
  compare,
  developmentWindows,
  practiceMove,
  historyFor,
  lenses,
  roles,
  signatures,
  version,
  type Analysis,
  type Frame,
  type RecordSource,
} from "./development";

const groups = { "Movement signatures": signatures, "Piece roles": roles, "Archetype Universe": lenses };
const rules = Object.values(groups).flat();
const notation = (e: Frame) => `${e.fullmove}${e.move.color === "w" ? "." : "..."} ${e.move.san}`;

export default function Development({ records }: { records: RecordSource[] }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="development" id="development" aria-label="Player development">
      <span className="chess-small-label">MAX INTELLIGENCE / PLAYER DEVELOPMENT</span>
      <h3>Across battles</h3>
      <p>
        Add up to ten PGNs below, earliest first. Choose the same player’s side in each game. Order follows
        import, not verified dates.
      </p>
      <div className="battle-controls">
        <button
          disabled={!records.length}
          aria-expanded={open && !!records.length}
          onClick={() => setOpen(!open)}
        >
          {open && records.length ? "Close development" : "Explore development"}
        </button>
      </div>
      {open && !!records.length && <Batch records={records} />}
    </section>
  );
}

// Scoring edits replace a record but keep the immutable move array. Avoid replaying
// every career on each keystroke; a loaded snapshot has fresh arrays.
const analysisCache = new WeakMap<RecordSource["moves"], Analysis>();
function Batch({ records }: { records: RecordSource[] }) {
  const { games, invalid } = useMemo(() => {
    const games: Analysis[] = [],
      invalid: number[] = [];
    for (const record of records) {
      try {
        const game = analysisCache.get(record.moves) ?? analyze(record);
        analysisCache.set(record.moves, game);
        games.push(game);
      } catch {
        invalid.push(record.number);
      }
    }
    return { games, invalid };
  }, [records]);
  return (
    <>
      {!!invalid.length && <p>Excluded: could not reconstruct game(s) {invalid.join(", ")}.</p>}
      {!!games.length && <Timeline key={games.map((g) => g.id).join(":")} games={games} />}
    </>
  );
}

function Timeline({ games }: { games: Analysis[] }) {
  const [piece, setPiece] = useState("");
  const [signal, setSignal] = useState(rules[0].label);
  const [left, setLeft] = useState(0);
  const [right, setRight] = useState(games.length - 1);
  const [reveal, setReveal] = useState(false);
  const [selection, select] = useState<{
    id: string;
    ply: number;
    source: number;
    practice?: boolean;
  } | null>(null);
  const histories = useMemo(() => rules.map((rule) => historyFor(games, rule, piece)), [games, piece]);
  const finding = histories.find((h) => h.type === signal)!;
  const windows = developmentWindows(finding);
  const lens = archetypes.find(([label]) => label === signal);
  const current = games.find((g) => g.id === selection?.id);
  const ply = selection?.ply ?? 0;
  const frame = current?.events[ply - 1];
  const pair = useMemo(() => compare(games[left], games[right]), [games, left, right]);
  function inspect(e: Frame, practice = false) {
    select({ id: e.game, ply: e.ply, source: e.ply, practice });
    requestAnimationFrame(() => document.getElementById("review-frame")?.scrollIntoView({ block: "start" }));
  }
  function evidence(e: Frame) {
    return (
      <button
        key={`${e.game}:${e.ply}`}
        title={`${e.move.before} → ${e.move.after}`}
        aria-pressed={current?.id === e.game && ply === e.ply}
        onClick={() => inspect(e)}
      >
        G{e.number} · {notation(e)}
      </button>
    );
  }
  function picker(label: string, index: number, change: (n: number) => void) {
    return (
      <label>
        {label}
        <select value={index} onChange={(event) => change(Number(event.target.value))}>
          {games.map((g, i) => (
            <option key={g.id} value={i}>
              Game {g.number} · {g.side === "w" ? "White" : "Black"}
              {reveal && ` vs ${g.opponent} · ${g.outcome}`}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <>
      <label>
        <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} /> Show PGN
        opponents and reported results
      </label>
      <OpponentStudy games={games} reveal={reveal} evidence={evidence} />
      <h4>Identity timeline · experimental lenses</h4>
      <details className="lens-catalog">
        <summary>Archetype Universe · explore all {lenses.length} hypotheses</summary>
        <p>
          Read each row in import order. A filled mark means a match, an outline means none, and a dash means
          too few turns. Multiple lenses can describe one move.
        </p>
        <div className="lens-options">
          {archetypes.map(([name]) => {
            const h = histories.find((item) => item.type === name)!;
            return (
              <button key={name} type="button" aria-pressed={signal === name} onClick={() => setSignal(name)}>
                <strong>{name}</strong>
                <span className="lens-marks" aria-hidden="true">
                  {h.rows.map((row) => (
                    <span key={row.game.id}>{!row.sufficient ? "–" : row.support.length ? "●" : "○"}</span>
                  ))}
                </span>
                <span>
                  {h.count}/{h.sample} qualifying games · {h.state}
                </span>
              </button>
            );
          })}
        </div>
      </details>
      <label>
        Filter signals by moving piece
        <select value={piece} onChange={(event) => setPiece(event.target.value)}>
          <option value="">All pieces</option>
          {Object.entries({ p: "Pawn", n: "Knight", b: "Bishop", r: "Rook", q: "Queen", k: "King" }).map(
            ([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ),
          )}
        </select>
      </label>
      <label>
        Inspect signal
        <select value={signal} onChange={(e) => setSignal(e.target.value)}>
          {Object.entries(groups).map(([name, items]) => (
            <optgroup key={name} label={name}>
              {items.map((rule) => (
                <option key={rule.label}>{rule.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <p>
        <strong>{finding.state}</strong> · {finding.count}/{finding.sample} qualifying games with a match.{" "}
        {finding.contradictory && "Contradictory games: the signal is absent in part of the sample."}
      </p>
      <p>
        {finding.method}. Bars show matches per eligible reviewed turn. The piece filter uses the type before
        moving and applies to signals; pressure and replay cover the full game. Nonmatches are counterexamples
        to consistency, not proof of the opposite.
      </p>
      {lens && (
        <aside className="lens-question">
          <strong>{lens[0]} · challenge the interpretation</strong>
          <p>{challenges[lens[0]]}</p>
          <span>Review prompt: {lens[5]}</span>
        </aside>
      )}
      {windows.change !== null && (
        <section className="trend-window" aria-label="Signal frequency over time">
          <h4>
            {signal} · {windows.change > 0 ? "+" : ""}
            {windows.change} percentage points
          </h4>
          <p>
            Matches per eligible turn, pooled across qualifying games. Longer games can contribute more turns.
          </p>
          <div className="development-track">
            {(
              [
                ["Earlier", windows.early],
                ["Later", windows.late],
              ] as const
            ).map(([label, period]) => (
              <article key={label}>
                <strong>
                  {label} · {period.games.map((n) => `G${n}`).join(", ")}
                </strong>
                <progress aria-label={`${label} match rate`} value={period.rate!} max={1} />
                {period.support.length}/{period.opportunities} turns · {Math.round(period.rate! * 100)}%
                <div className="battle-controls">
                  {period.support.length > 0 && <>Match {evidence(period.support[0])}</>}
                  {period.counter.length > 0 && <>Contrast {evidence(period.counter[0])}</>}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      <details>
        <summary>How to read the evidence · {version}</summary>
        <p>
          Three eligible turns qualify a game. Three qualifying games are needed for a trend. Emerging or
          declining means a switch between absence and presence across the two halves, with at least two
          positive games. An odd middle game belongs to the later half. All trends are provisional within this
          batch; no stable trait, intention or statistical significance is established.
        </p>
        <p>
          Pairs use the last matching turn in the second game. Pressure is the change in weighted attacks
          across the board from the reviewed side. Volatility averages absolute changes over all plies. The
          largest swing is a candidate turning point, not an evaluation. Role signals compare the moving piece
          with its previous turn. Career logs also show changes to stationary pieces. Captures, promotions and
          castling are recorded separately.
        </p>
      </details>
      <div className="development-track">
        {finding.rows.map(({ game, support, counter, rate, sufficient }) => (
          <article key={game.id}>
            <strong>
              G{game.number} · {game.side === "w" ? "White" : "Black"}
            </strong>
            {reveal && ` vs ${game.opponent} · ${game.outcome}`}
            <progress aria-label={`Game ${game.number} match rate`} value={rate ?? 0} max={1} />
            {support.length}/{support.length + counter.length} matches {!sufficient && "· sparse"} ·
            volatility {game.volatility}
            <div className="battle-controls">
              Peak Δ {game.pivot.pressure} {evidence(game.pivot)}
              {support.length > 0 && (
                <button type="button" onClick={() => inspect(support[0], true)}>
                  Practice {notation(support[0])}
                </button>
              )}
            </div>
            <details>
              <summary>
                Support ({support.length}) / counterexamples ({counter.length})
              </summary>
              Matches<div className="battle-controls">{support.map(evidence)}</div>
              Nonmatches<div className="battle-controls">{counter.map(evidence)}</div>
            </details>
          </article>
        ))}
      </div>
      {games.length < 2 ? (
        <p>Add another game for comparisons.</p>
      ) : (
        <>
          <h4>Compare games · MAX Render</h4>
          <div className="development-track">
            {picker("First game", left, setLeft)}
            {picker("Second game", right, setRight)}
          </div>
          {left === right ? (
            <p>Choose two different games.</p>
          ) : (
            <>
              <div className="development-track">
                {[games[left], games[right]].map((g) => (
                  <article key={g.id}>
                    <strong>G{g.number} · pressure by reviewed turn</strong>
                    <div className="battle-controls pressure-series">
                      {g.turns.map((e) => (
                        <span key={e.ply}>
                          {evidence(e)} Δ {e.pressure} · ring {e.danger} → {e.danger - e.relief}
                        </span>
                      ))}
                    </div>
                    <details>
                      <summary>Piece careers · observed moves and inferred roles</summary>
                      {Array.from(g.initial.keys())
                        .filter((origin) => origin[0] === g.side)
                        .map((origin) => {
                          const career = careerOf(g, origin);
                          return (
                            <details key={origin}>
                              <summary>
                                {origin} · {career.events.length} events
                              </summary>
                              Origin · {roleText(career.initial.roles)}
                              {career.events.map(({ frame, fact, next }) => (
                                <div className="battle-controls" key={frame.ply}>
                                  {evidence(frame)} {fact}
                                  {next && ` · ${next.square} · ${roleText(next.roles)}`}
                                </div>
                              ))}
                            </details>
                          );
                        })}
                    </details>
                  </article>
                ))}
              </div>
              <details>
                <summary>Archetype and role comparison · select to inspect</summary>
                {histories.map((h) => (
                  <div key={h.type} className="battle-controls">
                    <button aria-pressed={signal === h.type} onClick={() => setSignal(h.type)}>
                      {h.type}
                    </button>
                    {[left, right].map((i) => (
                      <span key={i}>
                        G{games[i].number}:{" "}
                        {h.rows[i].rate == null ? "—" : `${Math.round(h.rows[i].rate! * 100)}%`}
                      </span>
                    ))}{" "}
                    · {h.state}
                  </div>
                ))}
              </details>
              {(
                [
                  ["Same position · placement, turn, castling and en passant", pair.same],
                  ["Equal nonzero king-ring pressure", pair.responses],
                ] as const
              ).map(([label, pairs]) => (
                <details key={label}>
                  <summary>
                    {label} ({pairs.length})
                  </summary>
                  {pairs.length ? (
                    pairs.map(([a, b]) => (
                      <div className="battle-controls" key={a.ply}>
                        {evidence(a)} Δ {a.pressure} {evidence(b)} Δ {b.pressure}
                      </div>
                    ))
                  ) : (
                    <p>No comparable turns.</p>
                  )}
                </details>
              ))}
            </>
          )}
        </>
      )}
      {current && (
        <div id="review-frame">
          <h4>
            Source · Game {current.number} · {version}
          </h4>
          {frame && (
            <p>
              {notation(frame)} · {frame.lineage} {frame.move.from} → {frame.move.to}{" "}
              {frame.captured && `· captured ${frame.captured}`} {frame.rook && `· rook ${frame.rook}`} ·{" "}
              {roleText(frame.roles)} · covered targets: {frame.targets.join(", ") || "none"} · Δ{" "}
              {frame.pressure} · material {frame.balance}
            </p>
          )}
          {frame && frame.move.color === current.side && (
            <Practice
              key={`${current.id}:${frame.ply}:${frame.move.before}:${frame.move.san}:${selection?.practice}`}
              frame={frame}
              expanded={!!selection?.practice && ply === selection.source}
            />
          )}
          <details>
            <summary>Position references · FEN</summary>
            <code>{frame?.move.before ?? current.moves[0].before}</code>
            <br />
            <code>{frame?.move.after}</code>
          </details>
          <BattleStudio
            key={`${current.id}:${selection?.source}`}
            analysis={current}
            reviewNumber={current.number}
            fen={frame?.move.after ?? current.moves[0].before}
            moves={current.moves}
            ply={ply}
            replay
            onSeek={(next) => select((previous) => previous && { ...previous, ply: next })}
          />
        </div>
      )}
    </>
  );
}

function Practice({ frame, expanded }: { frame: Frame; expanded: boolean }) {
  const [choice, choose] = useState("");
  const alternatives = useMemo(
    () => new Chess(frame.move.before).moves().filter((san) => san !== frame.move.san),
    [frame],
  );
  const comparison = useMemo(
    () =>
      choice
        ? ([
            ["Recorded", practiceMove(frame, frame.move.san)],
            ["Alternative", practiceMove(frame, choice)],
          ] as const)
        : null,
    [frame, choice],
  );
  return (
    <details className="practice-turn" open={expanded}>
      <summary>Practice this decision · compare a legal alternative</summary>
      <p>Start just before {notation(frame)}. Which move would change the pressure or protect your king?</p>
      {!alternatives.length ? (
        <p>The recorded move was the only legal move.</p>
      ) : (
        <label>
          Try another move
          <select value={choice} onChange={(e) => choose(e.target.value)}>
            <option value="">Select a legal move</option>
            {alternatives.map((san) => (
              <option key={san}>{san}</option>
            ))}
          </select>
        </label>
      )}
      {comparison && (
        <div aria-live="polite">
          <div className="development-track">
            {comparison.map(([label, turn]) => (
              <article key={label}>
                <strong>
                  {label} · {turn.san}
                </strong>
                <p>
                  Pressure Δ {turn.pressure} · king-ring danger {turn.danger} · {turn.replies} legal replies
                </p>
                <code>{turn.after}</code>
              </article>
            ))}
          </div>
          <p>
            Compare one move from the same position. These counts describe the board, not which move is best.
            The replay follows the recorded game.
          </p>
        </div>
      )}
    </details>
  );
}
