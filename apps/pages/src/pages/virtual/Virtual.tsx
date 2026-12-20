import { World } from "./World";
import { useContext, useLayoutEffect, useMemo, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import {
  flagshipMoves,
  gameStatus,
} from "../../../../marketplace/src/chess/battle";
import SquareBoard from "../../../../marketplace/src/chess/SquareBoard";
import { replayAt } from "../../../../marketplace/src/chess/study";
import { useGovernor } from "../../layouts/GovernorLayout";
import { rolePolicy } from "../../security/RolePolicy";
import ReplayScene from "../../components/sports-replay/ReplayScene";
import "../../components/sports-replay/sports-replay.css";
import { SportsObservations } from "../../components/sports-observations/SportsObservations";
import {
  capabilities,
  lenses,
  CurrentReading,
  root,
  type Reading,
  type Lens,
} from "./capabilities";
import { chessReading, sportsReading, variation, study } from "./adapters";
import "./virtual.css";

const dimensions = ["Experiential", "Perceptual", "Anticipatory", "Adaptive"];

function Inspector({ reading: r, lens }: { reading: Reading; lens?: Lens }) {
  const ref = useContext(CurrentReading);
  useLayoutEffect(() => {
    if (!ref) return;
    ref.current = r;
    return () => {
      ref.current = null;
    };
  }, [r, ref]);
  const [dimension, setDimension] = useState(0);
  return (
    <div className="vf-read">
      <div className="eyebrow">Visible event · source</div>
      <p>{r.event}</p>
      <small>{r.source}</small>
      {lens === "nuance-engine" ? (
        <>
          <h3>Proposed intelligence dimensions</h3>
          <div className="vf-controls">
            {dimensions.map((name, index) => (
              <button
                key={name}
                aria-pressed={index === dimension}
                onClick={() => setDimension(index)}
              >
                {name}
              </button>
            ))}
          </div>
          <h3>{dimensions[dimension]} intelligence</h3>
          <p>{[r.change, r.relations, r.possibility, r.response][dimension]}</p>
          <small>
            Interpretation prompt only · no learning, awareness or intent
            estimation.
          </small>
        </>
      ) : (
        <>
          {lens !== "hidden-game" && (
            <>
              <h3>Derived transition</h3>
              <p>{r.change}</p>
              <details>
                <summary>Before → after</summary>
                <p>{r.before}</p>
                <p>{r.after}</p>
              </details>
              <p>
                Latent state: unavailable. No calibrated estimator or anomaly
                threshold.
              </p>
            </>
          )}
          {lens !== "max-flow" && (
            <>
              <h3>Relationships & constraints</h3>
              <p>{r.relations}</p>
              <p>{r.possibility}</p>
            </>
          )}
        </>
      )}
      <h3>Interpretation · unverified</h3>
      <p>{r.interpretation}</p>
      <small>
        Predictive confidence unavailable. No validation against real outcomes.
      </small>
      <World current={r} />
    </div>
  );
}
function Timeline({
  max,
  value,
  change,
  label,
}: {
  max: number;
  value: number;
  change: (value: number) => void;
  label: string;
}) {
  return (
    <div className="vf-controls">
      <button disabled={value === 1} onClick={() => change(value - 1)}>
        Previous
      </button>
      <input
        type="range"
        aria-label="Transition"
        min={1}
        max={max}
        value={value}
        onChange={(e) => change(Number(e.target.value))}
      />
      <output>{label}</output>
      <button disabled={value === max} onClick={() => change(value + 1)}>
        Next
      </button>
    </div>
  );
}

function ChessDesk({ lens }: { lens?: Lens }) {
  const { role } = useGovernor();
  const [studyLine, setLine] = useState(() => ({
    moves: flagshipMoves(),
    source: "MAX-CHESS · flagship example",
  }));
  const { moves, source } = studyLine;
  const [ply, setPly] = useState(3);
  const [alternative, setAlternative] = useState("");
  const [error, setError] = useState(false);
  const [before, showBefore] = useState(false);
  const prior = useMemo(() => replayAt(moves, ply - 1), [moves, ply]);
  const original = useMemo(
    () => chessReading(moves, ply, source),
    [moves, ply, source],
  );
  const result = useMemo(
    () =>
      alternative
        ? chessReading(
            variation(moves, ply, alternative, role),
            ply,
            "MAX-CHESS · local variation of " + source,
          )
        : original,
    [alternative, original, moves, ply, role, source],
  );
  function select(value: number) {
    setAlternative("");
    setPly(value);
    showBefore(false);
  }
  return (
    <>
      <div className="vf-grid">
        <div>
          <Timeline
            max={moves.length}
            value={ply}
            change={select}
            label={"Ply " + ply + " / " + moves.length}
          />
          <SquareBoard
            game={before ? prior : result.board}
            selected={null}
            moves={[]}
            flipped={false}
            last={
              before
                ? moves[ply - 2]
                : result.board.history({ verbose: true }).at(-1)
            }
            readOnly
            onSquare={() => {}}
          />
          <div className="vf-controls">
            <button aria-pressed={before} onClick={() => showBefore(!before)}>
              {before ? "Show after" : "Show before"}
            </button>
            <small>
              {before ? "Before" : "After"} ·{" "}
              {gameStatus(before ? prior : result.board)}
            </small>
          </div>
          <div className="vf-controls">
            {moves.map((move, index) => (
              <button
                key={index}
                aria-pressed={ply === index + 1}
                onClick={() => select(index + 1)}
              >
                {move.san}
              </button>
            ))}
          </div>
        </div>
        <Inspector reading={result.reading} lens={lens} />
      </div>
      <section className="panel">
        <h3>Compare a legal alternative</h3>
        {rolePolicy(role).canOperateSimulations ? (
          <label>
            Local preview · replaces ply {ply}{" "}
            <select
              value={alternative}
              onChange={(e) => {
                showBefore(false);
                setAlternative(e.target.value);
              }}
            >
              <option value="">Original · {moves[ply - 1].san}</option>
              {prior
                .moves()
                .filter((m) => m !== moves[ply - 1].san)
                .map((m) => (
                  <option key={m}>{m}</option>
                ))}
            </select>
          </label>
        ) : (
          <p>Governor access required for variations.</p>
        )}
        {alternative && (
          <>
            <p>
              Original: {original.reading.event} {original.reading.change}
            </p>
            <p>
              Alternative: {result.reading.event} {result.reading.change}
            </p>
          </>
        )}
        <details>
          <summary>Pressure changes by square · MAX-CHESS heuristic</summary>
          <p>
            {result.shift.squares
              .filter((s) => s.delta !== 0)
              .map((s) => s.square + ": " + s.delta)
              .join(" · ") || "No changes"}
          </p>
        </details>
        <details>
          <summary>Inspect your own PGN locally</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              try {
                const moves = study(
                  String(new FormData(e.currentTarget).get("study")),
                );
                setLine({ moves, source: "MAX-CHESS · staff PGN" });
                select(1);
                setError(false);
              } catch {
                setError(true);
              }
            }}
          >
            <label>
              One game · up to 80 plies
              <textarea
                aria-label="PGN"
                name="study"
                maxLength={4000}
                required
              />
            </label>
            <button>Inspect PGN</button>
          </form>
          {error && (
            <p role="alert">
              Unable to read that game. Check the moves and length. The previous
              study is still selected.
            </p>
          )}
        </details>
      </section>
    </>
  );
}

function SportsDesk({ lens }: { lens?: Lens }) {
  const { role } = useGovernor();
  const [step, change] = useState(11);
  const [option, choose] = useState<"A" | "B">("A");
  const { reading } = useMemo(
    () => sportsReading(step, option, role),
    [step, option, role],
  );
  return (
    <>
      <div className="vf-grid">
        <div>
          <Timeline
            max={16}
            value={step}
            change={change}
            label={step / 2 + " / 8 s"}
          />
          <ReplayScene option={option} progress={step / 16} />
          <p>Synthetic basketball · assumed vision cone, no tracking data.</p>
          {rolePolicy(role).canOperateSimulations ? (
            <div className="vf-controls">
              Local branch
              {(["A", "B"] as const).map((o) => (
                <button
                  aria-pressed={o === option}
                  key={o}
                  onClick={() => choose(o)}
                >
                  Pass to {o}
                </button>
              ))}
            </div>
          ) : (
            <p>Governor access required for alternative routes.</p>
          )}
        </div>
        <Inspector reading={reading} lens={lens} />
      </div>
      <details className="panel">
        <summary>
          Separate staff evidence · scores are not tracking data
        </summary>
        <SportsObservations readOnly />
      </details>
    </>
  );
}

export default function Virtual() {
  const { role } = useGovernor();
  const part = useParams()["*"];
  const lens = lenses.find((item) => item === part);
  const [sports, select] = useState(false);
  if (!rolePolicy(role).canViewDomain("max-virtual"))
    return <p>Staff access required.</p>;
  if (part && !lens) return <Link to={root}>Return to MAX VIRTUAL</Link>;
  return (
    <section className="vf">
      <div className="eyebrow">MAX VIRTUAL · LOCAL INSPECTION</div>
      <h1>{lens ? capabilities[lens].name : "MAX VIRTUAL"}</h1>
      <p>
        {lens
          ? capabilities[lens].purpose
          : "Follow a transition through MAX-FLOW, compare relationships in HIDDEN GAME and inspect possible interpretations in NUANCE ENGINE."}
      </p>
      <nav aria-label="Virtual environments">
        <NavLink end to={root}>
          Overview
        </NavLink>
        {lenses.map((l) => (
          <NavLink key={l} to={root + "/" + l}>
            {capabilities[l].name}
          </NavLink>
        ))}
      </nav>
      <div className="vf-controls">
        <button aria-pressed={!sports} onClick={() => select(false)}>
          MAX-CHESS
        </button>
        <button aria-pressed={sports} onClick={() => select(true)}>
          MAX-SPORTS
        </button>
        <small>
          {sports ? "Simulated play" : "Rules replay · experimental pressure"}
        </small>
      </div>
      {sports ? <SportsDesk lens={lens} /> : <ChessDesk lens={lens} />}
      <section className="panel">
        <h3>Connected workspaces</h3>
        <p>
          <Link to="/portal/max-sim">MAX-SIM</Link> · separate scenario viewer.
          No transition is submitted.{" "}
          <Link to="/portal/domains/max-games">MAX-GAMES</Link> · independent
          game workspace.
        </p>
        <p>
          {sports ? (
            <Link to="/portal/domains/max-sports/replay">
              Open Sports Replay
            </Link>
          ) : (
            <Link to="/hud#max-chess">
              Inspect an explicitly shared board in Spatial HUD
            </Link>
          )}{" "}
          · Switching domains resets this local study.
        </p>
        <p>
          Ask BEEMAX “What changed in the underlying state?” No verified MAX
          VIRTUAL executor or ICV mandate.
        </p>
      </section>
    </section>
  );
}
