import { useMemo, useState, type ReactNode } from "react";
import { lenses, type Analysis, type Frame } from "./development";
import { direct } from "./director";
import "./opponent.css";

type Phase = ReturnType<typeof direct>[number]["phase"];
type StudyProps = { games: Analysis[]; reveal: boolean; evidence: (frame: Frame) => ReactNode };
const phaseCache = new WeakMap<Analysis, Phase[]>();
function phases(game: Analysis) {
  const cached = phaseCache.get(game);
  if (cached) return cached;
  const values = direct(game.events.map((event) => event.evidence)).map((event) => event.phase);
  phaseCache.set(game, values);
  return values;
}

export function opponentLabels(games: Analysis[]) {
  return [
    ...new Set(
      games.map((game) => game.opponent).filter((label) => !/^(?:unknown|\?+|-|\s*)$/i.test(label.trim())),
    ),
  ];
}

// Every turn is assigned by the reviewed colour in its own game. Never join replies across records.
export function studyOpponents(games: Analysis[], lens: number, phase: Phase | "", opponent = "") {
  const records = games.filter((game) => !opponent || game.opponent === opponent);
  function side(reviewed: boolean) {
    const support: Frame[] = [],
      counter: Frame[] = [];
    const responses: { trigger: Frame; reply?: Frame }[] = [];
    const qualifying: number[] = [];
    for (const game of records) {
      const stages = phases(game);
      let turns = 0;
      game.events.forEach((frame, index) => {
        if (phase && stages[index] !== phase) return;
        if ((frame.move.color === game.side) === reviewed) {
          turns++;
          (lenses[lens].hit(frame) ? support : counter).push(frame);
        } else if (frame.forcing && !frame.move.san.endsWith("#")) {
          responses.push({ trigger: frame, reply: game.events[index + 1] });
        }
      });
      if (turns >= 3) qualifying.push(game.number);
    }
    const replies = responses.filter((pair) => pair.reply);
    const forcing = replies.filter((pair) => pair.reply?.forcing).length;
    return { support, counter, responses, forcing, answered: replies.length, qualifying };
  }
  return { games: records.map((g) => g.number), reviewed: side(true), opposing: side(false) };
}

export default function OpponentStudy(props: StudyProps) {
  const [open, setOpen] = useState(false);
  return (
    <details className="opponent-study" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Opponent study · compare both sides</summary>
      {open && <Comparison key={String(props.reveal)} {...props} />}
    </details>
  );
}

function Comparison({ games, reveal, evidence }: StudyProps) {
  const [lens, setLens] = useState(0);
  const [phase, setPhase] = useState<Phase | "">("");
  const [label, setLabel] = useState("");
  const labels = reveal ? opponentLabels(games) : [];
  const opponent = labels.includes(label) ? label : "";
  const stages = useMemo(() => [...new Set(games.flatMap(phases))], [games]);
  const result = useMemo(() => studyOpponents(games, lens, phase, opponent), [games, lens, phase, opponent]);
  return (
    <>
      <p>
        Review each side by its role in the game, even when colors change. Opposing players can differ. A
        shared PGN label does not verify identity.
      </p>
      <div className="opponent-filters">
        {reveal && labels.length > 0 ? (
          <label>
            PGN opponent
            <select value={opponent} onChange={(e) => setLabel(e.target.value)}>
              <option value="">All games</option>
              {labels.map((name) => (
                <option value={name} key={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span>
            {reveal ? "No named opponents in this batch." : "Reveal PGN opponents above to filter by label."}
          </span>
        )}
        <label>
          Study phase
          <select value={phase} onChange={(e) => setPhase(e.target.value as Phase | "")}>
            <option value="">All phases</option>
            {stages.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Study lens
          <select value={lens} onChange={(e) => setLens(Number(e.target.value))}>
            {lenses.map((rule, index) => (
              <option key={rule.label} value={index}>
                {rule.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        <strong>{result.games.map((game) => `G${game}`).join(" · ")}</strong> · {lenses[lens].method}. Counts
        include every piece. Phases are inferred from the board after each move.
      </p>
      <div className="development-track">
        {(
          [
            ["Reviewed player", result.reviewed],
            ["Opposing side", result.opposing],
          ] as const
        ).map(([name, group]) => {
          const turns = group.support.length + group.counter.length;
          return (
            <article key={name}>
              <strong>{name}</strong>
              <p>
                {turns
                  ? `${group.support.length}/${turns} turns match the lens`
                  : "No turns in this selection."}
              </p>
              {turns > 0 && (
                <progress aria-label={`${name} lens match rate`} value={group.support.length} max={turns} />
              )}
              <span>
                {group.qualifying.length < 3 ? "Insufficient evidence for a trend" : "Descriptive sample"} ·{" "}
                {group.qualifying.length} games with at least three selected turns.
              </span>
              <details>
                <summary>
                  Matches ({group.support.length}) and counterexamples ({group.counter.length})
                </summary>
                Matches<div className="battle-controls">{group.support.map(evidence)}</div>
                Other turns<div className="battle-controls">{group.counter.map(evidence)}</div>
              </details>
              <details>
                <summary>Responses to checks and captures</summary>
                <p>
                  {group.answered
                    ? `${group.forcing}/${group.answered} recorded replies also check or capture.`
                    : "No recorded replies."}{" "}
                  {group.responses.length - group.answered} missing. The phase filter applies to the
                  triggering move, regardless of lens.
                </p>
                {group.responses.map(({ trigger, reply }) => (
                  <div key={`${trigger.game}:${trigger.ply}`} className="battle-controls">
                    {evidence(trigger)} → {reply ? evidence(reply) : "No reply recorded"}
                  </div>
                ))}
              </details>
            </article>
          );
        })}
      </div>
    </>
  );
}
