import { useId, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { useTabDraft } from "../../../pages/src/hooks/useTabDraft";

const lessons = [
  { id: "mate", title: "Finish in one move", fen: "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1",
    prompt: "White: king g6, queen f7. Black: king h8. Find a move that gives check and leaves Black with no legal reply." },
  { id: "stalemate", title: "Recognise stalemate", fen: "7k/8/5K2/6Q1/8/8/8/8 w - - 0 1",
    prompt: "White: king f6, queen g5. Black: king h8. Find a move that leaves Black with no legal reply, without giving check." },
] as const;
type Lesson = (typeof lessons)[number];
type LessonId = Lesson["id"];
const isProgress = (value: unknown): value is LessonId[] =>
  Array.isArray(value) && value.length <= lessons.length && new Set(value).size === value.length &&
  value.every(id => lessons.some(lesson => lesson.id === id));

export default function AcademyDrill({ openStudy }: { openStudy: (game: Chess) => boolean }) {
  const [completed, setCompleted, storageFailed] =
    useTabDraft<LessonId[]>("marketplace-tab", "chess-academy-foundations", [], isProgress);
  const [active, setActive] = useState<LessonId>(completed.includes("mate") && !completed.includes("stalemate") ? "stalemate" : "mate");
  const lesson = lessons.find(item => item.id === active)!;
  const heading = useId();
  return <section id="academy" className="chess-tournament" aria-labelledby={heading}>
    <span className="chess-kicker">ACADEMY / ENDGAME FOUNDATIONS</span>
    <h2 id={heading}>{lesson.title}</h2>
    <p>Course progress: {completed.length} of {lessons.length} lessons complete in this tab.</p>
    <div className="battle-controls" role="group" aria-label="Endgame lessons">
      {lessons.map(item => <button key={item.id} type="button" aria-pressed={item.id === active}
        onClick={() => setActive(item.id)}>{item.title}{completed.includes(item.id) ? " · Complete" : ""}</button>)}
    </div>
    <Exercise key={lesson.id} lesson={lesson} openStudy={openStudy} complete={() =>
      setCompleted(current => current.includes(lesson.id) ? current : [...current, lesson.id])} />
    {storageFailed && <p role="alert">Course progress may be lost on reload because tab storage is unavailable.</p>}
    <p className="chess-footnote">The study board is a private copy. Drill results do not alter the match or count towards a rating.</p>
  </section>;
}

function Exercise({ lesson, openStudy, complete }: {
  lesson: Lesson; openStudy: (game: Chess) => boolean; complete: () => void;
}) {
  const choices = useMemo(() => new Chess(lesson.fen).moves({ verbose: true }), [lesson.fen]);
  const [choice, setChoice] = useState("");
  const [result, setResult] = useState("");
  function check() {
    const move = choices.find(candidate => candidate.san.replace(/#$/, "") === choice);
    if (!move) return;
    const board = new Chess(move.after);
    if (lesson.id === "mate" && board.isCheckmate()) {
      setResult("Checkmate. Drill solved.");
      complete();
    } else if (lesson.id === "stalemate" && board.isStalemate()) {
      setResult("Stalemate. Drill solved.");
      complete();
    } else if (board.isStalemate()) {
      setResult("Stalemate. Look for a move that also gives check.");
    } else if (board.isCheckmate()) {
      setResult("Checkmate. For stalemate, Black must have no legal move and must not be in check.");
    } else {
      setResult("Legal move, but Black can still reply. Try another move.");
    }
  }

  return <>
    <p>{lesson.prompt}</p>
    <div className="battle-controls">
      <button type="button" onClick={() => openStudy(new Chess(lesson.fen))}>Explore on the study board</button>
      <label>Choose a legal move
        <select value={choice} onChange={event => { setChoice(event.currentTarget.value); setResult(""); }}>
          <option value="">Select a move</option>
          {choices.map(move => <option key={move.san}>{move.san.replace(/#$/, "")}</option>)}
        </select>
      </label>
      <button type="button" disabled={!choice} onClick={check}>Check answer</button>
    </div>
    {result && <p role="status">{result}</p>}
  </>;
}
