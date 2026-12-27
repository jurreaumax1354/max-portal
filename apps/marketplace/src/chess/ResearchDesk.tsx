import { useState } from "react";
import { guidance, interpret, type Level } from "./chessAssistant";
import type { ResearchRecord, ReviewContext } from "./research";
import { downloadRecord } from "./replayArchive";

type Props = {
  context: ReviewContext;
  fen: string;
  record: ResearchRecord | null;
  busy: boolean;
  available: boolean;
  error: string;
  analyse: () => void;
};

export function ChessAssistant({ context, fen, record, busy, available, error, analyse }: Props) {
  const [level, setLevel] = useState<Level>("Beginner");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>("");
  function ask(text: string) {
    setQuestion(text);
    const response = guidance(text, level, fen, context);
    if (response === null && !available) {
      setAnswer("No engine search is available here. Check the game status and position.");
      return;
    }
    setAnswer(response);
    if (response === null) analyse();
  }
  return <section className="chess-guide" aria-label="Customer chess assistant">
    <h3>Ask BEEMAX · local chess guide</h3>
    <p>Reconstructed rules-based assistant · {context.source} · {context.status} · ply {context.ply}</p>
    <form onSubmit={event => { event.preventDefault(); ask(question); }}>
      <select aria-label="Explanation level" value={level} onChange={event => { setLevel(event.target.value as Level); setAnswer(""); }}>
        <option>Beginner</option><option>Intermediate</option><option>Expert</option>
      </select>
      <input aria-label="Chess question" maxLength={250} value={question} placeholder="Why e4? What tactics are available?"
        onChange={event => { setQuestion(event.target.value); setAnswer(""); }} />
      <button disabled={busy || !question.trim()}>Ask</button>
    </form>
    <div className="chess-provider-actions">{["Review my game", "Show tactics", "Compare candidates"].map(prompt =>
      <button type="button" key={prompt} disabled={busy || (prompt === "Compare candidates" && !available)} onClick={() => ask(prompt)}>{prompt}</button>)}</div>
    <div aria-live="polite">{answer ?? (busy ? "Requesting Stockfish lines…" : error ? "No interpretation. Retry the provider check." :
      record ? "Local interpretation · " + interpret(record, level) : "No verified analysis for this frame.")}</div>
  </section>;
}

export function Workbook({ record, history, clear }: {
  record: ResearchRecord | null; history: ResearchRecord[]; clear: () => void;
}) {
  return <details className="chess-guide">
    <summary>MAX-QGA research · reconstructed workbook ({history.length})</summary>
    <p>Read-only comparison using Stockfish order and MAX doctrine heuristics. Historical distortion scoring and novelty checks are unavailable.</p>
    {record ? <>
      <code>{record.fen}</code>
      <p>King-ring attacks (White / Black) before: {record.position.kingRingDanger.white} / {record.position.kingRingDanger.black}. After each first move:</p>
      <ol>{record.candidates.map(candidate => <li key={candidate.rank}>{candidate.san.join(" ")} · {candidate.kingRingDanger.white} / {candidate.kingRingDanger.black}</li>)}</ol>
    </> : <p>Compare candidates to inspect this position. Use Play to import a FEN or PGN.</p>}
    <p>Last five comparisons in memory. Downloads include game PGN and may contain player names and comments.</p>
    {history.map((item, index) => <details key={item.evidence.startedAt}>
      <summary>{item.source} · ply {item.ply} · {item.evidence.completedAt}</summary>
      <p>{item.fen} · {item.evidence.engine} · depth {item.evidence.settings.depth}</p>
      {item.candidates.map(line => <p key={line.rank}>{line.rank}. {line.san.join(" ")}</p>)}
      <button type="button" onClick={() => downloadRecord(`max-qga-workbook-${index + 1}.json`, "application/json", JSON.stringify(item, null, 2))}>Download comparison</button>
    </details>)}
    {!!history.length && <button type="button" onClick={clear}>Clear comparison history</button>}
  </details>;
}
