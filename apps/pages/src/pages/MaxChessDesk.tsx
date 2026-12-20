import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import type { Chess } from "chess.js";
import { useGovernor } from "../layouts/GovernorLayout";
import { ARENA_ORIGIN } from "../../../marketplace/src/chess/spatialContract";
import BattleStudio from "../../../marketplace/src/chess/BattleStudio";
import { flagship, flagshipMoves } from "../../../marketplace/src/chess/battle";
import StudyImport from "../../../marketplace/src/chess/StudyImport";
import "../../../marketplace/src/chess/max-chess.css";
import "../../../marketplace/src/chess/journey.css";
import "./max-games.css";
import MaxChessOperations from "./MaxChessOperations";

const Review = import.meta.env.DEV ? lazy(() => import("./MaxChessReview")) : null;
const CommercialDrill = import.meta.env.DEV ? lazy(() => import("./MaxChessCommercialDrill")) : null;

export default function MaxChessDesk() {
  const { token, actorId, role } = useGovernor();
  if (!actorId || !token || (!import.meta.env.DEV && token === "dev-bypass"))
    return <p role="status">Staff sign-in required.</p>;
  return <Inspection key={actorId} rehearse={role === "Governor"} />;
}

function Inspection({ rehearse }: { rehearse: boolean }) {
  const [record, setRecord] = useState(() => ({
    moves: flagshipMoves(), name: flagship.white + " vs " + flagship.black + " · demonstration", ms: 0,
  }));
  const [ply, seek] = useState(0);
  const [error, setError] = useState("");
  const [sequence, reset] = useState(0);
  function inspect(game: Chess) {
    const start = performance.now();
    const moves = game.history({ verbose: true });
    if (!moves.length || moves.length > 300) {
      setError("Choose a PGN with 1–300 half-moves for timeline inspection.");
      return false;
    }
    setError("");
    setRecord({ moves, name: "Staff import · PGN", ms: performance.now() - start });
    seek(0);
    reset(n => n + 1);
    return true;
  }
  return <section className="max-games max-chess" aria-label="MAX-CHESS operations">
    <div className="max-games__backlinks">
      <Link to="/portal/domains/max-games">← MAX-GAMES</Link>
      <Link to="/hud#max-chess">Spatial HUD ↗</Link>
      <a href={ARENA_ORIGIN + "/max-chess"} target="_blank" rel="noopener noreferrer">Customer Arena ↗</a>
    </div>
    <header className="chess-board-area">
      <span className="chess-kicker">PORTAL-OS1 / READ ONLY</span>
      <h1>MAX-CHESS · Battle Studio</h1>
      <p>Local play · two players or practice. No online match feed. Use Share with Spatial HUD in the Arena for live inspection.</p>
      <p role="status">{record.moves.length} half-moves
        {sequence > 0 && ` · History read in ${record.ms.toFixed(1)} ms`}</p>
      <p>Inspect an authorised PGN in memory. Leaving this page clears the import.</p>
      <StudyImport inspection open={inspect} />
      {error && <p role="alert">{error}</p>}
    </header>
    <BattleStudio key={sequence} inspectionTitle={record.name} moves={record.moves}
      fen={ply ? record.moves[ply - 1].after : record.moves[0].before}
      ply={ply} onSeek={seek} replay />
    <MaxChessOperations arena={ARENA_ORIGIN + "/max-chess"} />
    {rehearse && Review && <Suspense fallback={<p>Opening review…</p>}><Review /></Suspense>}
    {rehearse && CommercialDrill && <Suspense fallback={<p>Opening rehearsal…</p>}><CommercialDrill /></Suspense>}
  </section>;
}
