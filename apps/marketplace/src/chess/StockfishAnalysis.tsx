import { useEffect, useRef, useState } from "react";
import { ChessAssistant, Workbook } from "./ResearchDesk";
import { researchBoard, researchRecord, type ResearchRecord, type ReviewContext } from "./research";
import stockfishWorkerUrl from "stockfish.js/stockfish.js?url";
import { downloadRecord } from "./replayArchive";
import { startStockfishAnalysis, type StockfishEvidence } from "./stockfishAnalysis";

type Props = { fen: string; active: boolean; context?: ReviewContext; preview?: (san: string[]) => void };

/** Local analysis stays separate from game authority, MAX Practice and MAX-QGA. */
export default function StockfishAnalysis({ fen, active, preview, context = { source: "Position", pgn: "", moves: [], ply: 0, status: "" } }: Props) {
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [evidence, setEvidence] = useState<StockfishEvidence | null>(null);
  const [record, setRecord] = useState<ResearchRecord | null>(null);
  const [history, setHistory] = useState<ResearchRecord[]>([]);
  const frame = JSON.stringify([fen, context.source, context.ply, context.status, context.pgn]);
  let positionAvailable = false;
  try { positionAvailable = !researchBoard(fen).isGameOver(); } catch { /* The position is not usable. */ }
  const task = useRef<ReturnType<typeof startStockfishAnalysis> | null>(null);
  const generation = useRef(0);
  const latestFrame = useRef(frame);
  latestFrame.current = frame;

  useEffect(() => {
    generation.current++;
    task.current?.cancel();
    task.current = null;
    setBusy(false);
    setError("");
    setEvidence(null); setRecord(null);
    return () => { generation.current++; task.current?.cancel(); task.current = null; };
  }, [frame, active]);

  function run(depth: number, multiPV: number) {
    if (!active || !positionAvailable || busy || task.current) return;
    const capturedFen = fen;
    const request = ++generation.current;
    setBusy(true); setError(""); setEvidence(null); setRecord(null);
    const current = startStockfishAnalysis(capturedFen, {
      depth, multiPV, createWorker: () => new Worker(stockfishWorkerUrl),
    });
    task.current = current;
    void current.promise.then(result => {
      if (request !== generation.current || latestFrame.current !== frame) return;
      if (result.fen !== capturedFen) throw Error("Analysis returned for another position.");
      if (multiPV > 1) {
        const next = researchRecord(capturedFen, context, result);
        setRecord(next);
        setHistory(previous => [next, ...previous].slice(0, 5));
      }
      task.current = null; setVerified(true); setEvidence(result); setBusy(false);
    }).catch(cause => {
      if (request !== generation.current || latestFrame.current !== frame) return;
      task.current = null; setVerified(false); setBusy(false);
      setError(cause instanceof Error ? cause.message : "Stockfish is unavailable.");
    });
  }

  const status = error ? "RED · Failed" : busy ? "AMBER · Checking" : verified ? "GREEN · Verified locally" : "GREY · Not checked";
  return <section className="chess-provider" aria-labelledby="stockfish-title">
    <div className="chess-provider-head"><div><span className="chess-small-label">LOCAL POSITION ANALYSIS</span><h2 id="stockfish-title">Stockfish analysis</h2></div>
      <strong className={`chess-provider-status ${error ? "failed" : busy ? "checking" : verified ? "verified" : "unknown"}`} role="status">{status}</strong></div>
    <p>Stockfish is a separate, optional analysis provider. It does not play your moves or replace MAX intelligence. The current position stays on this device.</p>
    <ChessAssistant key={frame} context={context} fen={fen} record={record} busy={busy}
      available={active && positionAvailable && !error} error={error} analyse={() => run(6, 3)} />
    <div className="chess-provider-actions">
      <button type="button" disabled={busy || !active || !positionAvailable} onClick={() => run(1, 1)}>{error ? "Retry provider check" : "Check Stockfish"}</button>
      <button type="button" disabled={!verified || busy || !active || !positionAvailable} onClick={() => run(6, 3)}>Analyse this position</button>
    </div>
    {!positionAvailable && <p>Analysis is unavailable for this position.</p>}
    {error && <p role="alert">{error}</p>}
    {evidence && evidence.fen === fen && <div className="chess-provider-result" aria-live="polite">
      <p><strong>{evidence.engine}</strong> · depth {evidence.settings.depth} · {evidence.settings.multiPV} requested line{evidence.settings.multiPV === 1 ? "" : "s"} · standard chess · 1 thread · 16 MB hash · {evidence.completedAt}</p>
      <p>Scores are from the side to move; centipawns are hundredths of a pawn. Moves are in coordinate notation.</p>
      <ol>{evidence.lines.map(line => <li key={line.rank}>Line {line.rank}: {line.score.bound === "lower" ? "≥ " : line.score.bound === "upper" ? "≤ " : ""}{line.score.type === "cp" ? `${line.score.value} cp` : `mate ${line.score.value}`} · {line.moves.join(" ")}</li>)}</ol>
      <button type="button" onClick={() => downloadRecord("stockfish-analysis.json", "application/json", JSON.stringify(evidence, null, 2) + "\n")}>Export analysis evidence</button>
    </div>}
    {record && preview && <div className="chess-provider-actions">{record.candidates.map(line =>
      <button type="button" key={line.rank} onClick={() => preview(line.san)}>Explore {line.san[0]} in 3D</button>)}</div>}
    <Workbook record={record} history={history} clear={() => setHistory([])} />
    <div className="chess-provider-boundaries" aria-label="Other intelligence availability">
      <button type="button" disabled>GREY · Historical MAX-QGA scoring unavailable</button>
      <button type="button" disabled>GREY · BEEMAX staff operations unavailable</button>
      <button type="button" disabled>GREY · Original MAX engine unverified</button>
    </div>
    <p className="chess-footnote">Stockfish.js 10.0.2 is licensed under GPL-3.0. <a href="/licenses/stockfish-10.0.2/COPYING.txt">Licence</a> · <a href="/licenses/stockfish-10.0.2/source.tar.gz">Corresponding upstream source</a></p>
  </section>;
}
