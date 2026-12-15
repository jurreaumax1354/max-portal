import { useState } from "react";
import type { AnalysisEvent } from "./events";
import { describeRoles } from "./careers";
import "./competitive.css";

type Props = {
  events: AnalysisEvent[];
  step: number;
  seek: (ply: number) => void;
};

export default function Competitive({ events, step, seek }: Props) {
  const [pinned, setPinned] = useState<{ gameId: string; lineage: string }>();
  const active = events[step - 1];
  const pinnedHere =
    pinned &&
    pinned.gameId === active?.gameId &&
    events.some((e) => e.changes.some((c) => c.origin === pinned.lineage));
  const lineage = pinnedHere ? pinned.lineage : active?.lineage;
  const trail = events.filter((e) =>
    e.changes.some((c) => c.origin === lineage),
  );
  const candidates = events.filter((e) =>
    e.observations.some((o) => o.kind === "candidate"),
  );
  function link(e: AnalysisEvent) {
    return (
      <button
        key={e.ply}
        type="button"
        onClick={() => seek(e.ply)}
        aria-pressed={e.ply === step}
      >
        {e.ply} · {e.san}
      </button>
    );
  }
  return (
    <section
      className="chess-competitive"
      aria-label="Competitive intelligence"
    >
      <h3>Competitive intelligence</h3>
      <p>
        Inspect the record one ply at a time. Attack lines include pinned
        pieces. Candidates are prompts for review, not engine verdicts.
      </p>
      {events.length === 0 ? (
        <p>Play a move to begin analysis.</p>
      ) : (
        <>
          <div
            className="battle-controls"
            role="group"
            aria-label="Tactical candidates"
          >
            {candidates.length
              ? "Review a candidate"
              : "No fork or loose piece detected in this record."}
            {candidates.map(link)}
          </div>
          {!active ? (
            <div className="battle-controls">First move {link(events[0])}</div>
          ) : (
            <>
              <h4>
                Ply {active.ply} · {active.san}
              </h4>
              <div className="competitive-evidence">
                <div>
                  {active.observations.map((o) => (
                    <p key={o.text}>
                      <strong>{o.kind}</strong> {o.text}
                      {o.counterevidence && (
                        <small>Consider: {o.counterevidence}</small>
                      )}
                    </p>
                  ))}
                  <p>
                    Defended from: {active.defenders.join(", ") || "nowhere"} ·
                    Attacked from: {active.challengers.join(", ") || "nowhere"}
                  </p>
                </div>
                <div>
                  <h4>Piece trail · {lineage}</h4>
                  <p>
                    Origin IDs follow the same piece through promotion. Select a
                    ply to review a move, capture or role change.
                  </p>
                  <div
                    className="battle-controls"
                    role="group"
                    aria-label="Piece trail"
                  >
                    {trail.map((e) => (
                      <button
                        key={e.ply}
                        type="button"
                        aria-pressed={e.ply === step}
                        onClick={() => {
                          setPinned({
                            gameId: active.gameId,
                            lineage: lineage!,
                          });
                          seek(e.ply);
                        }}
                      >
                        {e.ply} · {e.san} ·{" "}
                        {e.captured === lineage
                          ? "Captured"
                          : e.rook === lineage
                            ? "Castled"
                            : e.lineage === lineage
                              ? "Moved"
                              : "Role change"}
                      </button>
                    ))}
                    {pinnedHere && (
                      <button
                        type="button"
                        onClick={() => setPinned(undefined)}
                      >
                        Follow mover
                      </button>
                    )}
                  </div>
                  <details>
                    <summary>
                      Position and role changes · {active.changes.length}
                    </summary>
                    {active.changes.map(({ origin, prior, next }) => (
                      <p key={origin}>
                        {origin} · {prior.square} {describeRoles(prior.roles)} →{" "}
                        {next
                          ? `${next.square} ${describeRoles(next.roles)}`
                          : "Captured"}
                      </p>
                    ))}
                  </details>
                </div>
              </div>
              <details>
                <summary>
                  Evidence · {active.gameId} / ply {active.ply}
                </summary>
                <span>Before</span>
                <code>{active.before}</code>
                <span>After</span>
                <code>{active.after}</code>
              </details>
            </>
          )}
        </>
      )}
    </section>
  );
}
