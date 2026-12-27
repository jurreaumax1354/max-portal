import { useState } from "react";
import type { sportsLab } from "../../../../../portal-os/sports-lab";
import "./SportsLab.css";

const pct = (value: number) => (100 * value).toFixed(1) + "%";

export function SportsLab({ lab }: { lab: ReturnType<typeof sportsLab> }) {
  const [selected, select] = useState(0);
  const [frame, seek] = useState(0);
  const game = lab.games[selected];
  const play = game.moments[frame];
  const c = lab.calibration;
  const forecast = game.forecast;
  return (
    <section className="sports-lab">
      <h2>Sports Bar · Multi-game wall</h2>
      <p>
        Synthetic basketball · Final scores · Select a game for its closing two
        minutes.
      </p>
      <div className="sports-lab__grid">
        {lab.games.map((g, i) => (
          <button
            key={g.id}
            type="button"
            aria-pressed={selected === i}
            onClick={() => {
              select(i);
              seek(0);
            }}
          >
            {g.id} · FINAL
            <strong>
              {g.home} {g.homeScore} : {g.awayScore} {g.away}
            </strong>
          </button>
        ))}
      </div>
      <article>
        <h3>Watch Center · Instant replay</h3>
        <div aria-live="polite">
          Q4 · {Math.floor(play.remaining / 60)}:
          {String(play.remaining % 60).padStart(2, "0")} left
          <strong>
            {game.home} {play.homeScore} : {play.awayScore} {game.away}
          </strong>
          {play.scorer} +{play.points} for {play.team}{" "}
          {play.assist && "· Assist by " + play.assist}
        </div>
        <label>
          Replay timeline · Play {frame + 1} of {game.moments.length}
          <input
            type="range"
            min="0"
            max={game.moments.length - 1}
            value={frame}
            onChange={(e) => seek(Number(e.target.value))}
          />
        </label>
        <div className="sports-lab__grid">
          {game.moments.map((m, i) => (
            <button
              key={m.ref}
              type="button"
              aria-pressed={frame === i}
              onClick={() => seek(i)}
            >
              {m.homeScore} : {m.awayScore}{" "}
              {m.leadChange ? "· Lead change" : ""}
            </button>
          ))}
        </div>
        <small>Source · {play.ref}</small>
      </article>
      <div className="sports-lab__grid">
        <article>
          <h3>MAX-FLOW</h3>
          {play.unanswered} unanswered points by {play.team} in this window.{" "}
          {play.leadChange && "The lead changed hands."}
        </article>
        <article>
          <h3>NUANCE</h3>
          {play.assist
            ? play.assist +
              " has assisted " +
              play.assistedPoints +
              " points since the two-minute mark."
            : "No assist recorded for this point."}
        </article>
        <article>
          <h3>MAX Hidden Gems</h3>
          <p>
            {game.gem.assist} created the most assisted points in this window (
            {game.gem.assistedPoints}).
          </p>
          <button
            type="button"
            onClick={() =>
              seek(game.moments.findIndex((m) => m.ref === game.gem.ref))
            }
          >
            Replay {game.gem.ref}
          </button>
        </article>
      </div>
      <article>
        <h3>MAX Predictions · Pregame</h3>
        <strong>
          {game.home} {pct(forecast.homeWinProbability)} · {game.away}{" "}
          {pct(forecast.awayWinProbability)}
        </strong>
        <p>
          Model confidence {pct(forecast.confidence)} (fixed) · Simulation
          standard error {pct(game.samplingError)} · {lab.trials} runs · Seed{" "}
          {game.seed}
        </p>
        <p>
          Final verified against {game.sources.join(" and ")} · Brier score{" "}
          {game.grade.brierScore.toFixed(4)}
        </p>
        <details>
          <summary>MAX Research Desk · {lab.model}</summary>
          <p>
            Fixed basketball baseline, no team inputs. Synthetic sample of{" "}
            {c.count} finals: predicted home wins {pct(c.expected)}, observed{" "}
            {pct(c.observed)}. Aggregate calibration gap {pct(c.gap)} · Mean
            Brier score {c.meanBrier.toFixed(4)}.
          </p>
          <p>
            Sampling error measures simulation noise only. Independent
            validation on real games remains outstanding.
          </p>
        </details>
      </article>
    </section>
  );
}
