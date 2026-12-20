import { Link } from "react-router-dom";
import { useState } from "react";

// Public editorial examples only. No release IDs, order actions or staff data.
const formats = [
  [
    "Pregame Intelligence Brief",
    "A snapshot before kickoff",
    "Through the cutoff, Harbor and Mesa each have three games on file. Later updates are excluded.",
  ],
  [
    "Team Intelligence Report",
    "One team over time",
    "Harbor opened two of three sample games with a running play. Three starts cannot establish a season trend.",
  ],
  [
    "Matchup Analysis",
    "Two teams in comparable situations",
    "Both teams have second-down plays on file. Their distances differ, so a direct conversion comparison is withheld.",
  ],
  [
    "Historical Game Intelligence",
    "Reconstruct a past contest",
    "The sample log stops at halftime. The second half and final result are unknown.",
  ],
  [
    "Tactical and Geometry Analysis",
    "Where the action developed",
    "Two recorded carries reached the left edge. No tracking data supports a spacing estimate.",
  ],
  [
    "SICM Assessment",
    "Coherence across six qualified measures",
    "Assessment withheld. Pressure evidence is incomplete, so no score is shown.",
  ],
  [
    "Custom Intelligence Report",
    "One question reviewed by an analyst",
    "Which possessions began in midfield? Two match the question; one lacks a starting location.",
  ],
] as const;

export default function SportsReports() {
  const [selected, select] = useState(0);
  const [name, scope, example] = formats[selected];
  return (
    <section aria-labelledby="reports-title">
      <Link to="/sports">← Sports</Link>
      <p className="eyebrow">MAX-SPORTS / FORMAT PREVIEW</p>
      <h1 id="reports-title">Intelligence reports</h1>
      <p>Explore fictional examples. Reports are not available for purchase.</p>
      <div className="sports-formats">
        <div role="group" aria-label="Report formats">
          {formats.map(([title], index) => (
            <button
              key={title}
              aria-pressed={selected === index}
              onClick={() => select(index)}
            >
              {title}
            </button>
          ))}
        </div>
        <article aria-live="polite">
          <small>
            ILLUSTRATION / {selected + 1} OF {formats.length}
          </small>
          <h2>{name}</h2>
          <strong>{scope}</strong>
          <p>{example}</p>
          <small>Fictional editorial sample · No real game data</small>
        </article>
      </div>
      <p>
        No live forecasts, betting advice, unsupported personnel claims, live
        coverage or subscriptions.
      </p>
      <Link className="button" to="/account">
        Account &amp; orders
      </Link>{" "}
      <Link className="button" to="/library">
        My library
      </Link>
    </section>
  );
}
