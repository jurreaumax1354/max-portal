import { Tournament } from "./Tournament";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Link } from "react-router-dom";
import { SharePosition } from "./SharePosition";
import { destinations, position } from "./spatialContract";
import { gameStatus } from "./battle";
import BattleStudio from "./BattleStudio";
import ChessScene from "./ChessScene";
import ValidationLab from "./ValidationLab";
import { isString, useTabDraft } from "../../../pages/src/hooks/useTabDraft";
import "./max-chess.css";
import "./journey.css";
import StudyImport from "./StudyImport";
import { replayAt } from "./study";
import SquareBoard from "./SquareBoard";

export default function MaxChess({ worldDistrict = false }: { worldDistrict?: boolean }) {
  useEffect(() => {
    if (location.hash === "#validation") document.getElementById("validation")?.scrollIntoView();
  }, []);
  const [savedPgn, setSavedPgn, storageFailed] = useTabDraft(
    "marketplace-tab",
    "chess-game-pgn",
    "",
    isString,
  );
  const [live] = useState(() => {
    const next = new Chess();
    if (savedPgn) {
      try {
        next.loadPgn(savedPgn);
      } catch {
        return new Chess();
      }
    }
    return next;
  });
  const [study, setStudy] = useState<Chess | null>(null);
  const game = study ?? live;
  const [source, setSource] = useState(0);
  const [promotion, setPromotion] = useState("q");
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<Square | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [view, setView] = useState<"3d" | "2d">("3d");
  const [message, setMessage] = useState("");

  const [ply, setPly] = useState<number | null>(null);
  const history = useMemo(() => game.history({ verbose: true }), [game, revision]);
  const arenaPgn = useMemo(() => history.length ? game.pgn() : "", [game, history]);
  const board = useMemo(() => {
    if (ply === null || !history.length) return game;
    return replayAt(history, ply);
  }, [game, history, ply]);
  const seek = useCallback((next: number | null) => {
    setSelected(null);
    setPly(next);
  }, []);

  const last = history[(ply ?? history.length) - 1];
  const snapshot = useMemo(() => position(board, selected, ply !== null), [board, selected, ply, revision]);
  const legalMoves = useMemo(() => destinations(board, selected), [board, selected, revision]);
  const status = gameStatus(board);
  const [manualSeek, setManualSeek] = useState(0);
  const selectHistory = useCallback((next: number | null) => {
    setManualSeek(value => value + 1);
    seek(next);
  }, [seek]);

  const openStudy = useCallback((next: Chess | null) => {
    if (study && !window.confirm("Leave this study? Export its PGN first to keep your changes.")) return false;
    setStudy(next);
    setSource(value => value + 1);
    selectHistory(null);
    setMessage("");
    document.getElementById("play")?.focus();
    return true;
  }, [study, selectHistory]);

  function persistGame() {
    selectHistory(null);
    if (!study) setSavedPgn(game.pgn());
    setRevision((value) => value + 1);
  }

  function chooseSquare(square: Square) {
    setMessage("");
    if (ply !== null || game.isGameOver()) return;
    if (selected && legalMoves.includes(square)) {
      const candidate = game.moves({ square: selected, verbose: true }).find((move) => move.to === square);
      try {
        game.move({ from: selected, to: square, ...(candidate?.promotion ? { promotion } : {}) });
        persistGame();
      } catch {
        setMessage("That move is not legal.");
      }
      setSelected(null);
      return;
    }

    const piece = board.get(square);
    setSelected(selected !== square && piece?.color === game.turn() ? square : null);
  }

  function resetGame() {
    if ((history.length || game.getHeaders().FEN) && !window.confirm("Start over? Export your current line first to keep it.")) return;
    game.reset();
    setSource(value => value + 1);
    setSelected(null);
    setMessage("");
    persistGame();
  }

  function undoMove() {
    if (game.undo()) {
      setSelected(null);
      setMessage("");
      persistGame();
    }
  }

  function exportGame() {
    const url = URL.createObjectURL(new Blob([game.pgn()], { type: "application/x-chess-pgn" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "max-chess-game.pgn";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }


  const boardProps = { game: board, selected, moves: legalMoves, flipped, last, onSquare: chooseSquare, readOnly: ply !== null || board.isGameOver() };
  return (
    <div className="max-chess">
      <nav className="chess-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Marketplace</Link><span>/</span><Link to="/games">Games</Link><span>/</span><strong>MAX-CHESS</strong>
      </nav>

      <header className="chess-title-row">
        <div>
          <span className="chess-kicker"><span className="chess-dot" /> WELCOME TO MAX-CHESS</span>
          <h1>See the game <em>differently.</em></h1>
          <p>Play a local game, explore the board, and review your decisions.</p>
        </div>
      </header>

      <nav className="chess-journey" aria-label="Chess workspace">
        <a href="#play">Arena</a><a href="#studio">Battle Studio</a><a href="#import-review">Review games</a><a href="#development">Player development</a><a href="#tournament">Tournament</a>
      </nav>
      <section className="chess-play" id="play" tabIndex={-1} aria-label="Chess game">
        <div className="chess-board-area">
          <div className="chess-board-top">
            <div><span className="chess-small-label">{study ? "STUDY / LOCAL COPY" : "THE BOARD / LOCAL PLAY"}</span><h2>{ply === null ? board.isGameOver() ? "Game complete." : "Make your move." : `Replay · ${ply} / ${history.length}`}</h2></div>
            <div className="chess-view-toggle" role="group" aria-label="Board view">
              <button type="button" aria-pressed={view === "3d"} onClick={() => setView("3d")}>3D</button>
              <button type="button" aria-pressed={view === "2d"} onClick={() => setView("2d")}>2D</button>
            </div>
          </div>

          <div className="chess-board-wrap">
            {view === "3d" ? <ChessScene {...boardProps} /> : <SquareBoard {...boardProps} />}
          </div>

          <div className="chess-board-bottom">
            <span aria-live="polite"><span className="chess-dot" /> {status}</span>
            <div>
              <button type="button" onClick={() => setFlipped((value) => !value)}>↻ Flip board</button>
              <button type="button" onClick={undoMove} disabled={ply !== null || history.length === 0}>Undo</button>
              <button type="button" onClick={resetGame}>New game</button>
              <button type="button" onClick={exportGame}>Export PGN</button>
            </div>
          </div>
          {message && <p className="chess-error" role="status">{message}</p>}
          {storageFailed && <p className="chess-error" role="alert">Browser storage is unavailable or full. Export the game before reloading.</p>}
        </div>

        <aside className="chess-game-panel">
          <div className="chess-panel-head"><span className="chess-small-label">YOUR GAME</span><span className="chess-live">● LOCAL</span></div>
          <h3>{study ? "Study board" : "Play the position."}</h3>
          {study && <><p>Changes stay in this study until you leave. Export the line to keep it.</p><button onClick={() => openStudy(null)}>Resume original game</button></>}
          <StudyImport open={openStudy} />
          <div className="chess-matchup"><span>♔ {game.getHeaders().White && game.getHeaders().White !== "?" ? game.getHeaders().White : "White player"}</span>
            <span>♚ {game.getHeaders().Black && game.getHeaders().Black !== "?" ? game.getHeaders().Black : "Black player"}</span></div>
          <p>Two-player chess on this device. Select a piece, then choose a highlighted destination.</p>
          <div className="chess-move-list" role="group" aria-label="Move history">
            {history.length === 0 ? <p>Moves will appear here.</p> : history.map((move, index) => (
              <button key={index} aria-pressed={ply === index + 1} onClick={() => selectHistory(index + 1)}>
                {move.color === "w" ? `${move.before.split(" ")[5]}. ` : index === 0 ? `${move.before.split(" ")[5]}… ` : ""}{move.san}
              </button>
            ))}
          </div>
          {!!history.length && <button onClick={() => selectHistory(ply === null ? 0 : null)}>
            {ply === null ? "Replay from start" : "Return to live board"}
          </button>}
          {ply !== null && <button onClick={() => openStudy(new Chess(board.fen()))}>Practice from this position</button>}
          <label className="promotion-choice">Promote pawns to<select value={promotion} onChange={e => setPromotion(e.target.value)}>
            <option value="q">Queen</option><option value="r">Rook</option><option value="b">Bishop</option><option value="n">Knight</option>
          </select></label>
          <div className="chess-actions"><a href="#studio" onClick={() => setManualSeek(value => value + 1)}>Analyze this position</a><a href="#import-review">Prepare a review</a></div>
          {!worldDistrict && <SharePosition key={source} snapshot={snapshot} />}
        </aside>
      </section>

      <p className="chess-play-note">Local two-player chess · Standard rules · Pawn promotion defaults to queen · Export a PGN to keep your game</p>
      <div id="studio"><BattleStudio key={source} arenaStatus={status} manualSeek={manualSeek} fen={board.fen()} moves={history} ply={ply ?? history.length} replay={ply !== null} onSeek={seek} /></div>
      <Tournament />
      <ValidationLab arenaPgn={arenaPgn} openStudy={openStudy} fen={board.fen()} />
      <footer className="chess-end">
        <span>MAX<span>CHESS</span></span>
        <p>Which reality will become the future?</p>
        <Link to="/games">← Back to Marketplace</Link>
      </footer>
    </div>
  );
}
