import { claimReason, describeResult, draw, finish, opponent, recordMove, winAgainst } from "./match";
import { Tournament } from "./Tournament";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Link } from "react-router-dom";
import { SharePosition } from "./SharePosition";
import { destinations, position } from "./spatialContract";
import { gameStatus } from "./battle";
import BattleStudio from "./BattleStudio";
import ChessScene from "./ChessScene";
import { defaultAppearance } from "./visuals/presets";
import ValidationLab from "./ValidationLab";
import { isString, useTabDraft } from "../../../pages/src/hooks/useTabDraft";
import "./max-chess.css";
import "./journey.css";
import StudyImport from "./StudyImport";
import { replayAt } from "./study";
import SquareBoard from "./SquareBoard";
import { isPracticeDepth, type PracticeDepth } from "./practice";
import { preparePracticeRequest } from "./practiceRequest";
import AcademyDrill from "./AcademyDrill";
import { downloadRecord } from "./replayArchive";
import { redoGroup, undoGroup, type RedoGroup } from "./moveHistory";

export default function MaxChess({ worldDistrict = false }: { worldDistrict?: boolean }) {
  useEffect(() => {
    if (location.hash === "#play") document.getElementById("play")?.scrollIntoView();
    if (location.hash === "#validation") document.getElementById("validation")?.scrollIntoView();
    if (location.hash === "#academy") document.getElementById("academy")?.scrollIntoView();
  }, []);
  const [savedPgn, setSavedPgn, storageFailed] = useTabDraft(
    "marketplace-tab",
    "chess-game-pgn",
    "",
    isString,
  );
  const [{ live, unreadableDraft }] = useState(() => {
    const next = new Chess();
    if (savedPgn) {
      try {
        next.loadPgn(savedPgn);
      } catch {
        // The parser can modify its instance before rejecting the record.
        return { live: new Chess(), unreadableDraft: savedPgn };
      }
    }
    return { live: next, unreadableDraft: null };
  });
  const [study, setStudy] = useState<Chess | null>(null);
  const game = study ?? live;
  const [source, setSource] = useState(0);
  const [promotion, setPromotion] = useState("q");
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<Square | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [appearance, setAppearance] = useState(defaultAppearance);
  const [view, setView] = useState<"3d" | "2d">("3d");
  const [message, setMessage] = useState("");

  const [future, setFuture] = useState<RedoGroup[]>([]);
  const cancelPractice = useRef<ReturnType<typeof preparePracticeRequest> | null>(null);
  const contextGeneration = useRef(0);
  const [generation, setGeneration] = useState(0);
  const invalidatePractice = useCallback((reason?: "difficulty") => {
    setGeneration(++contextGeneration.current);
    cancelPractice.current?.(reason);
  }, []);
  const [ply, setPly] = useState<number | null>(null);
  const history = useMemo(() => game.history({ verbose: true }), [game, revision]);
  const arenaPgn = useMemo(() => history.length ? game.pgn() : "", [game, history]);
  const board = useMemo(() => {
    if (ply === null || !history.length) return game;
    return replayAt(history, ply);
  }, [game, history, ply]);
  const seek = useCallback((next: number | null) => {
    invalidatePractice();
    setSelected(null);
    setPly(next);
  }, [invalidatePractice]);

  const last = history[(ply ?? history.length) - 1];
  const snapshot = useMemo(() => position(board, selected, ply !== null), [board, selected, ply, revision]);
  const legalMoves = useMemo(() => destinations(board, selected), [board, selected, revision]);
  const [archive, setArchive, archiveFailed] = useTabDraft<string[]>(
    "marketplace-tab", "recent-chess", [], (items): items is string[] => Array.isArray(items) && items.every(isString),
  );
  const computer = !study && game.getHeaders().Black === opponent;
  const result = !study && ply === null ? describeResult(game) : "";
  const finished = !!result || (!!study && game.isGameOver());
  const thinking = computer && !finished && ply === null && game.turn() === "b";
  const claim = !study && !finished && ply === null && claimReason(game);
  const boardStatus = gameStatus(board);
  // The board library's isDraw() includes claimable positions. Arena replay
  // follows the match policy and only displays recorded results at the end.
  const replayResult = !study && ply !== null && (ply === history.length ? describeResult(game) : describeResult(board));
  const replayClaim = !study && ply !== null && !replayResult && claimReason(board);
  const status = result || replayResult || (claim || replayClaim
    ? `Draw available · ${board.turn() === "w" ? "White" : "Black"} to move${board.isCheck() ? " — check" : ""}`
    : boardStatus);
  const [stalled, setStalled] = useState(false);
  const [retry, setRetry] = useState(0);
  const retryRequested = useRef(false);
  const [practiceDepth, setPracticeDepth] = useTabDraft<PracticeDepth>("marketplace-tab", "chess-practice-depth", 2, isPracticeDepth);
  const currentPracticeDepth = useRef(practiceDepth);
  const [manualSeek, setManualSeek] = useState(0);
  const selectHistory = useCallback((next: number | null) => {
    setManualSeek(value => value + 1);
    seek(next);
  }, [seek]);

  const openStudy = useCallback((next: Chess | null, initialPly: number | null = null) => {
    if (study && !window.confirm("Leave this study? Export its PGN first to keep your changes.")) return false;
    setFuture([]);
    setStudy(next);
    setSource(value => value + 1);
    selectHistory(initialPly);
    setMessage("");
    document.getElementById("play")?.focus();
    return true;
  }, [study, selectHistory]);

  function persistGame() {
    selectHistory(null);
    if (!study) setSavedPgn(game.pgn());
    setRevision((value) => value + 1);
  }

  // Layout cleanup releases the request during the route commit.
  useLayoutEffect(() => {
    setStalled(false);
    if (!thinking || generation !== contextGeneration.current) return;
    const isRetry = retryRequested.current;
    retryRequested.current = false;
    const stop = preparePracticeRequest({
      snapshot: { generation, fen: game.fen(), depth: practiceDepth },
      currentContext: () => game.turn() === "b" && !describeResult(game) ? {
        generation: contextGeneration.current, fen: game.fen(), depth: currentPracticeDepth.current,
      } : null,
      createWorker: () => new Worker(new URL("./practice.worker.ts", import.meta.url), { type: "module" }),
      legalMove: san => game.moves().includes(san),
      accept: san => {
        game.move(san);
        setFuture([]);
        recordMove(game);
        persistGame();
      },
      recover: () => setStalled(true),
      retry: isRetry,
    });
    cancelPractice.current = stop;
    return () => {
      stop();
      if (cancelPractice.current === stop) cancelPractice.current = null;
    };
  }, [thinking, game, revision, retry, practiceDepth, generation]);

  function concede(reason: string, score: string) {
    if (!window.confirm(reason + " · " + score + ". End this game?")) return;
    invalidatePractice();
    setFuture([]);
    finish(game, score, reason);
    setSelected(null);
    persistGame();
  }

  function chooseSquare(square: Square) {
    setMessage("");
    if (ply !== null || finished || thinking) return;
    if (selected && legalMoves.includes(square)) {
      const candidate = game.moves({ square: selected, verbose: true }).find((move) => move.to === square);
      try {
        game.move({ from: selected, to: square, ...(candidate?.promotion ? { promotion } : {}) });
        setFuture([]);
        if (!study) recordMove(game);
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

  function resetGame(practice = computer) {
    if (!result && (history.length || game.getHeaders().FEN) && !window.confirm("Start over? Export your current line first to keep it.")) return;
    if (result) setArchive(items => [game.pgn(), ...items].slice(0, 8));
    invalidatePractice();
    setFuture([]);
    game.reset();
    if (!study) {
      game.setHeader("White", practice ? "You" : "White player");
      game.setHeader("Black", practice ? opponent : "Black player");
    }
    setSource(value => value + 1);
    setSelected(null);
    setMessage("");
    persistGame();
  }

  function undoMove() {
    if (result || ply !== null || !history.length) return;
    invalidatePractice();
    const group = undoGroup(game, computer);
    if (!group.length) return;
    setFuture(items => [...items, group]);
    if (!study) recordMove(game);
    setSelected(null);
    setMessage("");
    persistGame();
  }

  function redoMove() {
    const group = future.at(-1);
    if (!group || finished || thinking || ply !== null) return;
    if (!redoGroup(game, group)) {
      setFuture([]);
      setMessage("That move can no longer be redone.");
      return;
    }
    setFuture(items => items.slice(0, -1));
    if (!study) recordMove(game);
    setMessage("");
    persistGame();
  }

  function exportGame() {
    const url = URL.createObjectURL(new Blob([game.pgn()], { type: "application/x-chess-pgn" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "max-chess-game.pgn";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }


  const cancelSelection = () => { setSelected(null); setMessage(""); };
  const boardProps = { game: board, selected, moves: legalMoves, flipped, last, onSquare: chooseSquare, onCancel: cancelSelection, readOnly: ply !== null || finished || thinking };
  return (
    <div className="max-chess">
      {!worldDistrict && <>
      <nav className="chess-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Marketplace</Link><span>/</span><Link to="/games">Games</Link><span>/</span><strong>MAX-CHESS</strong>
      </nav>

      <header className="chess-title-row">
        <div>
          <span className="chess-kicker"><span className="chess-dot" /> WELCOME TO MAX-CHESS</span>
          <h1>See the game <em>differently.</em></h1>
          <p>Play a friend here or face MAX Practice. Replay every decision in Battle Studio.</p>
        </div>
      </header>

      <nav className="chess-journey" aria-label="Chess workspace">
        <a href="#play">Arena</a><a href="#studio">Battle Studio</a><a href="#import-review">Review games</a><a href="#development">Player development</a><a href="#academy">Academy</a><a href="#tournament">Tournament</a>
      </nav>
      </>}
      <section className="chess-play" id="play" tabIndex={-1} aria-label="Chess game">
        <div className="chess-board-area">
          <div className="chess-board-top">
            <div><span className="chess-small-label">{study ? "STUDY / LOCAL COPY" : "THE BOARD / LOCAL PLAY"}</span><h2>{ply === null ? finished ? "Game complete." : thinking ? stalled ? "Reply paused." : "Thinking…" : "Make your move." : `Replay · ${ply} / ${history.length}`}</h2></div>
            <div className="chess-view-toggle" role="group" aria-label="Board view">
              <button type="button" aria-pressed={view === "3d"} onClick={() => setView("3d")}>3D</button>
              <button type="button" aria-pressed={view === "2d"} onClick={() => setView("2d")}>2D</button>
            </div>
          </div>

          <div className="chess-board-wrap">
            {view === "3d" ? <ChessScene {...boardProps} appearance={appearance} onAppearanceChange={setAppearance} /> : <SquareBoard {...boardProps} />}
          </div>

          <div className="chess-board-bottom">
            <div className="match-status" role="status"><small>{ply !== null ? "Replay" : result ? "Final" : `Move ${board.moveNumber()}`}</small><span>{status}</span></div>
            <div>
              <button type="button" onClick={() => setFlipped((value) => !value)}>↻ Flip board</button>
              <button type="button" onClick={undoMove} disabled={!!result || ply !== null || history.length === 0}>Undo</button>
              <button type="button" onClick={redoMove} disabled={!future.length || finished || thinking || ply !== null}>Redo</button>
              <button type="button" onClick={() => resetGame()}>New game</button>
              <button type="button" onClick={exportGame}>Export PGN</button>
            </div>
          </div>
          {message && <p className="chess-error" role="status">{message}</p>}
          {unreadableDraft !== null && (
            <div className="chess-error">
              <p role="alert">The saved game could not be restored. A new board opened. Download the original draft before leaving or reloading after play.</p>
              <button type="button" onClick={() => downloadRecord("max-chess-unrestored-draft.pgn", "application/x-chess-pgn", unreadableDraft)}>Download original draft</button>
            </div>
          )}
          {(storageFailed || archiveFailed) && <p className="chess-error" role="alert">Browser storage is unavailable or full. Export the game before reloading.</p>}
        </div>

        <aside className="chess-game-panel">
          <div className="chess-panel-head"><span className="chess-small-label">YOUR GAME</span><span className="chess-live">● LOCAL</span></div>
          <h3>{study ? "Study board" : computer ? "Practice match" : "Pass & play"}</h3>
          {study && <><p>Changes stay in this study until you leave. Export the line to keep it.</p><button onClick={() => openStudy(null)}>Resume original game</button></>}
          {!study && <div className="match-options">
            <button aria-pressed={!computer} disabled={!computer} onClick={() => resetGame(false)}>Two players</button>
            <button aria-pressed={computer} disabled={computer} onClick={() => resetGame(true)}>Play computer</button>
          </div>}
          {computer && <label className="promotion-choice">Practice search
            <select value={practiceDepth} disabled={thinking} onChange={event => {
              const depth = Number(event.currentTarget.value);
              if (!thinking && isPracticeDepth(depth) && depth !== practiceDepth) {
                invalidatePractice("difficulty");
                currentPracticeDepth.current = depth;
                setPracticeDepth(depth);
              }
            }}>
              <option value={1}>Quick · one ply</option>
              <option value={2}>Standard · two plies</option>
            </select>
          </label>}
          {thinking && stalled && <p role="alert">No reply received. <button onClick={() => { retryRequested.current = true; setRetry(v => v + 1); }}>Retry move</button> or undo your move.</p>}
          <div className="chess-matchup"><span>♔ {game.getHeaders().White && game.getHeaders().White !== "?" ? game.getHeaders().White : "White player"}</span>
            <span>♚ {game.getHeaders().Black && game.getHeaders().Black !== "?" ? game.getHeaders().Black : "Black player"}</span></div>
          <p>{computer ? "You play White against a local practice opponent. Search depth is not a rating." : "Two-player chess on this device."} Select a piece, then a highlighted square.</p>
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
          {!study && ply === null && (result
            ? <button onClick={() => resetGame()}>Rematch</button>
            : <>
              {claim && !thinking && <button onClick={() => concede(claim, draw)}>Claim draw · {claim}</button>}
              {!!history.length && !thinking && <button onClick={() => concede("Resignation", winAgainst(game))}>Resign</button>}
            </>)}
          <label className="promotion-choice">Promote pawns to<select value={promotion} onChange={e => setPromotion(e.target.value)}>
            <option value="q">Queen</option><option value="r">Rook</option><option value="b">Bishop</option><option value="n">Knight</option>
          </select></label>
          {!!archive.length && <details>
            <summary>Recent games · this tab</summary>
            {archive.map((pgn, index) => <button key={index} onClick={() => {
              try {
                const past = new Chess();
                past.loadPgn(pgn);
                openStudy(past, past.history().length ? 0 : null);
              } catch { setMessage("This record could not be opened."); }
            }}>{index + 1} · {pgn.includes(opponent) ? opponent : "Two players"} · {pgn.trim().split(/\s+/).at(-1)}</button>)}
          </details>}
          <StudyImport open={openStudy} />
          {worldDistrict ? <Link to="/max-chess">Open the full MAX-CHESS workspace ↗</Link> : <>
          <div className="chess-actions"><a href="#studio" onClick={() => setManualSeek(value => value + 1)}>Analyze this position</a><a href="#import-review">Prepare a review</a></div>
          {!(["isolated-preview", "restricted-preview"].includes(import.meta.env.MODE)) && <SharePosition key={source} snapshot={snapshot} />}
          </>}
        </aside>
      </section>

      {!worldDistrict && <>
      <p className="chess-play-note">Local chess · Untimed · Pawn promotion defaults to queen · Export a PGN to keep your game</p>
      <div id="studio"><BattleStudio key={source} arenaStatus={status} manualSeek={manualSeek} fen={board.fen()} moves={history} ply={ply ?? history.length} replay={ply !== null} onSeek={seek} /></div>
      <AcademyDrill openStudy={openStudy} />
      <Tournament />
      <ValidationLab arenaPgn={arenaPgn} openStudy={openStudy} fen={board.fen()} />
      <footer className="chess-end">
        <span>MAX<span>CHESS</span></span>
        <p>Which reality will become the future?</p>
        <Link to="/games">← Back to Marketplace</Link>
      </footer>
      </>}
    </div>
  );
}
