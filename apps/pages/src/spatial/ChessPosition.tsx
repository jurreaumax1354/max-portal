import { useEffect, useMemo, useState } from "react";
import { SQUARES, type Square } from "chess.js";
import { ARENA_ORIGIN, READY, decodePosition, destinations } from "../../../marketplace/src/chess/spatialContract";
import { localRoles, describeRoles } from "../../../marketplace/src/chess/careers";
import { buildEvents } from "../../../marketplace/src/chess/events";
import { navigateSquares } from "../../../marketplace/src/chess/SquareBoard";
import { pressureShift } from "../../../marketplace/src/chess/battle";

const symbols: Record<string, string> = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

export function ChessPosition() {
  const [frame, setFrame] = useState<ReturnType<typeof decodePosition>>(null);
  const [notice, setNotice] = useState("Open MAX-CHESS and choose Share with Spatial HUD to inspect a board.");
  const [inspect, setInspect] = useState<Square | null>(null);
  const [cursor, setCursor] = useState<Square>("e2");
  const [pressure, setPressure] = useState(true);
  useEffect(() => {
    if (!window.opener || location.hash !== "#max-chess") return;
    const { port1, port2 } = new MessageChannel();
    let sequence = 0;
    let deadline = Date.now() + 12000;
    let closed = false;
    const end = () => {
      if (closed) return;
      closed = true;
      clearInterval(timer);
      port1.postMessage("detach");
      port1.close();
      port2.close();
    };
    const disconnect = () => {
      end();
      setFrame(null);
      setNotice("Board disconnected. Share again from the Arena.");
    };
    const timer = window.setInterval(() => {
      if (Date.now() > deadline || !window.opener || window.opener.closed) disconnect();
    }, 2000);
    port1.onmessage = ({ data }) => {
      if (closed) return;
      if (data === "pulse" && sequence) { deadline = Date.now() + 12000; return; }
      const next = decodePosition(data, sequence);
      if (!next) { disconnect(); return; }
      sequence = next.sequence;
      deadline = Date.now() + 12000;
      setInspect(null);
      setFrame(next);
    };
    // Only the exact Arena origin can receive this private reply port.
    const ready = window.setTimeout(() => {
      if (!closed) window.opener?.postMessage(READY, ARENA_ORIGIN, [port2]);
    }, 0);
    window.addEventListener("pagehide", disconnect);
    return () => {
      window.removeEventListener("pagehide", disconnect);
      clearTimeout(ready);
      end();
    };
  }, []);

  const fen = frame?.game.fen();
  const before = frame?.move?.before;
  const shift = useMemo(() => fen ? pressureShift(before ?? fen, fen) : null, [before, fen]);
  const roles = useMemo(() => frame?.move ? localRoles(frame.move) : null, [frame]);
  // Only this validated transition is available on the port. Never infer a career from one frame.
  const event = useMemo(() => frame?.move ? buildEvents([frame.move], "HUD frame")[0] : null, [frame]);
  if (!frame || !shift) return <p role="status">{notice}</p>;
  const { game, move, replay } = frame;
  const focus = inspect ?? frame.selected;
  const targets = destinations(game, focus);
  const details = shift.squares.find(item => item.square === focus);
  return <div className="hud-position">
    <strong>MAX-CHESS / {replay ? "REPLAY" : "LIVE"} · READ ONLY</strong>
    <p>{game.turn() === "w" ? "White" : "Black"} to move · {move ? `${move.from} → ${move.to} · ${move.san}` : "Initial position"}</p>
    <div className="hud-board" onKeyDown={navigateSquares} role="group" aria-label="Inspect shared chess position">
      {SQUARES.map(square => {
        const piece = game.get(square);
        const net = shift.squares.find(item => item.square === square)!.netPressure;
        const tone = pressure && net ? (net > 0 ? "white-control" : "black-control") : "";
        return <button key={square} tabIndex={cursor === square ? 0 : -1} onFocus={() => setCursor(square)} aria-label={`${square} ${piece ? `${piece.color === "w" ? "white" : "black"} ${piece.type}` : "empty"}`}
          className={`${game.squareColor(square)} ${tone} ${targets.includes(square) ? "legal" : ""} ${move && [move.from, move.to].includes(square) ? "trail" : ""}`}
          aria-pressed={focus === square} onClick={() => setInspect(inspect === square ? null : square)}>
          <span className={piece?.color}>{piece && symbols[piece.type]}</span>
        </button>;
      })}
    </div>
    <p aria-live="polite">{focus ? `${inspect ? "Inspect" : "Arena"} ${focus} · Legal: ${targets.join(", ") || "none"}` : "Select a square to inspect · Gold marks the last move"}</p>
    <button aria-pressed={pressure} onClick={() => setPressure(!pressure)}>MAX Intelligence · Pressure {pressure ? "on" : "off"}</button>
    {pressure && move && <p className="hud-chess-shift">Pressure change · {shift.largest.map(({ square, delta }) => `${square} ${delta > 0 ? "+" : ""}${delta.toFixed(2)}`).join(" / ") || "No change"} · Positive toward White</p>}
    {move && roles && <p className="hud-chess-shift">Tactical event · {move.captured ? "Capture" : "No capture"}{game.isCheck() ? " · Check" : ""}{move.promotion ? ` · Promoted to ${move.promotion}` : ""}
      <br />Role hypothesis · {move.from}: {describeRoles(roles.before.roles)} → {move.to}: {describeRoles(roles.after.roles)}</p>}
    {event && <details className="hud-chess-shift">
      <summary>Inspect this move</summary>
      <p>Calculated · Material (White minus Black) {event.material}. Geometric defenders of {event.to}: {event.defenders.join(", ") || "none"}.</p>
      {event.observations.filter(item => item.kind === "candidate").map(item => <p key={item.text}>Candidate · {item.text} {item.counterevidence}</p>)}
      <small>Only the latest transition is shared. Return to Arena for the full piece history.</small>
    </details>}
    {pressure && <small>Weighted attacks · Mint: White {details?.whitePressure.toFixed(1)} / Violet: Black {details?.blackPressure.toFixed(1)} · Heuristic only</small>}
  </div>;
}
