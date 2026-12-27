import { claimReason, describeResult, draw, finish, opponent, recordMove, winAgainst } from "./match";
import { Tournament } from "./Tournament";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import { Link, useMatch } from "react-router-dom";
import { SharePosition } from "./SharePosition";
import { destinations, position } from "./spatialContract";
import { gameStatus } from "./battle";
import BattleStudio from "./BattleStudio";
import ChessScene from "./ChessScene";
import { boardFinishes, defaultAppearance, type BoardAppearance } from "./visuals/presets";
import ValidationLab from "./ValidationLab";
import { isString, useTabDraft } from "../../../pages/src/hooks/useTabDraft";
import "./max-chess.css";
import "./journey.css";
import "./signature.css";
import StudyImport from "./StudyImport";
import { replayAt } from "./study";
import SquareBoard from "./SquareBoard";
import { isPracticeDepth, type PracticeDepth } from "./practice";
import { preparePracticeRequest } from "./practiceRequest";
import AcademyDrill from "./AcademyDrill";
import { downloadRecord } from "./replayArchive";
import { redoGroup, undoGroup, type RedoGroup } from "./moveHistory";
import LocalPlayerCameras from "./LocalPlayerCameras";
import StockfishAnalysis from "./StockfishAnalysis";
import { DeviceGameBackup } from "./DeviceGameBackup";

const workspaces = [
  ["play", "PLAY MAX"], ["live-arena", "LIVE ARENA"], ["engine-arena", "ENGINE ARENA"],
  ["3d-board", "3D BOARD"], ["studio", "MATCH REPLAY"], ["position-analysis", "ANALYSIS LAB"],
  ["intelligence", "CHESS INTELLIGENCE"], ["tournament", "COMPETITION"], ["development", "MY GM JOURNEY"],
  ["review", "GAME REVIEW"], ["records", "SAVED GAMES"], ["engine-tools", "STOCKFISH"],
] as const;
type Workspace = typeof workspaces[number][0];
const sections: ReadonlyArray<{ label: string; target: Workspace; members: readonly Workspace[] }> = [
  { label: "PLAY", target: "play", members: ["play", "3d-board"] },
  { label: "GAMES", target: "tournament", members: ["tournament", "live-arena"] },
  { label: "ENGINES", target: "engine-arena", members: ["engine-arena", "engine-tools"] },
  { label: "ANALYSIS", target: "position-analysis", members: ["position-analysis", "review", "intelligence", "development"] },
  { label: "HISTORY", target: "studio", members: ["studio", "records"] },
];

function workspaceForHash(hash: string): Workspace {
  const anchor = hash.replace(/^#/, "");
  if (anchor === "import-review" || anchor === "validation") return "review";
  if (anchor === "academy") return "development";
  return workspaces.find(([id]) => id === anchor)?.[0] ?? "play";
}

export default function MaxChess() {
  const allowHud = useMatch("/max-chess") && !["isolated-preview", "restricted-preview"].includes(import.meta.env.MODE);
  const [workspace, setWorkspace] = useState<Workspace>(() => workspaceForHash(window.location.hash));
  const deck = useRef<HTMLDivElement>(null);
  const section = sections.find(group => group.members.includes(workspace))!;

  useLayoutEffect(() => {
    if (deck.current) deck.current.scrollTop = 0;
  }, [workspace]);

  function openWorkspace(next: Workspace) {
    setWorkspace(next);
    if (next === "3d-board") setView("3d");
    if (window.location.hash !== "#" + next)
      window.history.pushState(window.history.state, "", "#" + next);
  }
  const [savedPgn, setSavedPgn, storageFailed] = useTabDraft(
    "marketplace-tab",
    "chess-game-pgn",
    "",
    isString,
  );
  const [{ live, unreadableDraft }, setLive] = useState(() => {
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
  const [showCoordinates, setShowCoordinates] = useState(true);
  const [view, setView] = useState<"3d" | "2d">("3d");
  const [message, setMessage] = useState("");

  useEffect(() => {
    function syncWorkspace() {
      const next = workspaceForHash(window.location.hash);
      setWorkspace(next);
      if (next === "3d-board") setView("3d");
    }
    window.addEventListener("hashchange", syncWorkspace);
    return () => window.removeEventListener("hashchange", syncWorkspace);
  }, []);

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
  const [archiveError, setArchiveError] = useState("");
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
    if (!["play", "live-arena", "engine-arena", "3d-board"].includes(workspace)) {
      setWorkspace("play");
      window.location.hash = "play";
      window.requestAnimationFrame(() => document.getElementById("play")?.focus());
    } else document.getElementById("play")?.focus();
    return true;
  }, [study, selectHistory, workspace]);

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

  function restoreGame(restored: Chess) {
    if (!window.confirm("Replace the current local game with the device save? Export the current game first if you want to keep it.")) return false;
    invalidatePractice();
    setFuture([]);
    setSelected(null);
    selectHistory(null);
    setSavedPgn(restored.pgn());
    setLive({ live: restored, unreadableDraft: null });
    setSource(value => value + 1);
    setMessage("");
    return true;
  }


  const cancelSelection = () => { setSelected(null); setMessage(""); };
  const [guide, setGuide] = useState(false);
  const [line, setLine] = useState<{ san: string[]; step: number; root: string } | null>(null);
  const researchOpen = workspace === "3d-board" && guide;
  const analysisActive = researchOpen || workspace === "position-analysis" || workspace === "engine-tools";
  const root = JSON.stringify([board.fen(), source, ply, revision]);
  const preview = researchOpen && line?.root === root ? line : null;
  useEffect(() => {
    if (!researchOpen || line?.root !== root) setLine(null);
  }, [researchOpen, root, line]);
  const variation = useMemo(() => {
    if (!preview) return null;
    const copy = new Chess(board.fen());
    for (const san of preview.san.slice(0, preview.step)) copy.move(san, { strict: true });
    return copy;
  }, [preview, board]);
  function explore(san: string[]) {
    setSelected(null);
    setView("3d");
    setGuide(true);
    setLine({ san, root, step: 1 });
    setWorkspace("3d-board");
    window.location.hash = "3d-board";
  }
  const boardProps = variation ? {
    game: variation, selected: null, moves: [], flipped, last: variation.history({ verbose: true }).at(-1),
    onSquare: () => {}, readOnly: true,
  } : { game: board, selected, moves: legalMoves, flipped, last, onSquare: chooseSquare, onCancel: cancelSelection, readOnly: ply !== null || finished || thinking };
  return (
    <div className="max-chess chess-command-center">
      <div className="chess-mast">
        <header className="chess-title-row">
          <img src="/max-chess.svg" alt="" width="104" height="80" />
          <div>
            <strong>MAX-<em>CHESS</em></strong>
            <h1>Command Center</h1>
          </div>
        </header>
      <nav className="chess-sections" aria-label="Chess sections">
        {sections.map(({ label, target, members }) => <a key={target} href={`#${target}`}
          aria-current={members.includes(workspace) ? "location" : undefined}
          onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); openWorkspace(target); }}>{label}</a>)}
      </nav>
      </div>
      <label className="chess-switcher">Workspace
        <select value={workspace} onChange={event => openWorkspace(workspaceForHash(event.target.value))}>
          {sections.map(group => <optgroup key={group.label} label={group.label}>
            {workspaces.filter(([id]) => group.members.includes(id)).map(([id, label]) =>
              <option key={id} value={id}>{label}</option>)}
          </optgroup>)}
        </select>
      </label>
      <nav className="chess-journey" aria-label="Chess workspace">
        {workspaces.map(([id, label]) => <a key={id} href={`#${id}`} hidden={!section.members.includes(id)}
          aria-current={workspace === id ? "location" : undefined}
          onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); openWorkspace(id); }}>{label}</a>)}
      </nav>
      <div ref={deck} className="chess-command-deck" role="region" aria-label={`${section.label} workspace`} tabIndex={0}>
      {workspace === "engine-arena" && <p className="chess-workspace-note">MAX Practice is the local opponent. <a href="#engine-tools">Open Stockfish analysis</a>. The original MAX playing engine is not connected.</p>}
      <div className={researchOpen ? "chess-research-layout" : workspace === "live-arena" ? "chess-live-layout" : undefined}>
      <div className="chess-board-workspace" hidden={!["play", "live-arena", "engine-arena", "3d-board"].includes(workspace)}>
      <section className="chess-play" id="play" tabIndex={-1} aria-label="Chess game">
        <div className="chess-board-area">
          {workspace === "3d-board" && <div className="chess-provider-actions">
            <button type="button" aria-expanded={researchOpen} aria-controls="arena-research" onClick={() => setGuide(!guide)}>
              {guide ? "Game controls" : "Ask BEEMAX · analyse & explore"}
            </button>
          </div>}
          <div className="chess-board-top">
            <div><span className="chess-small-label">{preview ? "STOCKFISH / READ ONLY" : study ? "STUDY / LOCAL COPY" : "LOCAL BOARD"}</span><h2>{preview ? "Candidate variation" : ply === null ? finished ? "Game complete." : thinking ? stalled ? "Reply paused." : "Thinking…" : "Make your move." : `Replay · ${ply} / ${history.length}`}</h2></div>
            <div className="chess-view-toggle" role="group" aria-label="Board view">
              <button type="button" aria-pressed={view === "3d"} onClick={() => setView("3d")}>3D</button>
              <button type="button" aria-pressed={view === "2d"} onClick={() => setView("2d")}>2D</button>
            </div>
          </div>

          <div className="chess-board-wrap">
            {view === "3d" ? <ChessScene {...boardProps} appearance={appearance} onAppearanceChange={setAppearance} showCoordinates={showCoordinates} /> : <SquareBoard {...boardProps} appearance={appearance} showCoordinates={showCoordinates} />}
          </div>
          {view === "2d" && <fieldset className="chess-looks">
            <legend>2D board appearance</legend>
            <div className="chess-looks-options">
              <label>Board finish
                <select value={appearance.finish} onChange={event => {
                  const finish = event.currentTarget.value;
                  if (finish === "environment" || Object.hasOwn(boardFinishes, finish))
                    setAppearance(current => ({ ...current, finish: finish as BoardAppearance["finish"] }));
                }}>
                  <option value="environment">Environment default</option>
                  {Object.entries(boardFinishes).map(([id, finish]) => <option value={id} key={id}>{finish.label}</option>)}
                </select>
              </label>
              <label><span>Coordinates</span>
                <span><input type="checkbox" checked={showCoordinates} onChange={event => setShowCoordinates(event.currentTarget.checked)} /> Show 2D coordinates</span>
              </label>
              <button type="button" onClick={() => {
                setAppearance(current => ({ ...current, finish: "environment" }));
                setShowCoordinates(true);
              }}>Reset 2D appearance</button>
            </div>
            <p>Board finish also applies to 3D. Piece collections and environments are configured in 3D.</p>
          </fieldset>}

          {preview && <div className="chess-guide">
            <label>Variation · {preview.step} / {preview.san.length}
              <input type="range" min={0} max={preview.san.length} value={preview.step}
                onChange={event => setLine({ ...preview, step: Number(event.target.value) })} />
            </label>
            <p role="status">{preview.san.slice(0, preview.step).join(" ") || "Start position"} · Assistant follows the starting position.</p>
            <button onClick={() => setLine(null)}>Return to analysed position</button>
          </div>}
          <div className="chess-board-bottom" hidden={!!preview}>
            <div className="match-status" role="status"><small>{ply !== null ? "Replay" : result ? "Final" : `Move ${board.moveNumber()}`}</small><span>{status}</span></div>
            <div>
              <button type="button" onClick={() => setFlipped((value) => !value)}>↻ Flip board</button>
              <button type="button" onClick={undoMove} disabled={!!result || ply !== null || history.length === 0}>Undo</button>
              <button type="button" onClick={redoMove} disabled={!future.length || finished || thinking || ply !== null}>Redo</button>
              <button type="button" onClick={() => resetGame()}>New game</button>
              <button type="button" onClick={exportGame}>Export PGN</button>
              <button type="button" onClick={() => downloadRecord("max-chess-position.fen", "text/plain", board.fen() + "\n")}>Export displayed FEN</button>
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

        <aside hidden={researchOpen} className="chess-game-panel">
          <div className="chess-panel-head"><span className="chess-small-label">MATCH ROOM</span><span className="chess-live">● LOCAL</span></div>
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
          {!study && <DeviceGameBackup game={live} restore={restoreGame} />}
          <div className="chess-matchup"><span data-turn={board.turn() === "w" && !finished}>{game.getHeaders().White && game.getHeaders().White !== "?" ? game.getHeaders().White : "White player"}</span>
            <span data-turn={board.turn() === "b" && !finished}>{game.getHeaders().Black && game.getHeaders().Black !== "?" ? game.getHeaders().Black : "Black player"}</span></div>
          <p>{computer ? "You play White against a local practice opponent. Search depth is not a rating." : "Two-player chess on this device."} Select a piece, then a highlighted square.</p>
          <div className="chess-record-title">Move history <span>{history.length} half-moves</span></div>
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
          <StudyImport open={openStudy} />
          <div className="chess-actions"><a href="#position-analysis">Analyze this position</a><a href="#import-review">Prepare a review</a><a href="#records">Recent games</a></div>
          {allowHud && <SharePosition key={source} snapshot={snapshot} />}
        </aside>
      </section>
      </div>
      <div id="arena-research" hidden={!analysisActive}>
        <StockfishAnalysis fen={board.fen()} active={analysisActive} preview={explore}
          context={{ source: study ? "Study" : computer ? "MAX Practice" : "Pass & play", status,
            moves: history, ply: ply ?? history.length, pgn: arenaPgn }} />
      </div>
      {workspace === "live-arena" && <LocalPlayerCameras
        white={game.getHeaders().White && game.getHeaders().White !== "?" ? game.getHeaders().White : "White player"}
        black={game.getHeaders().Black && game.getHeaders().Black !== "?" ? game.getHeaders().Black : "Black player"}
        available={!study && ply === null} computer={computer} />}
      </div>

      <p className="chess-play-note" hidden={!["play", "live-arena", "engine-arena", "3d-board"].includes(workspace)}>Local chess · Untimed · Pawn promotion defaults to queen · Export a PGN to keep your game</p>
      <div id="studio" hidden={workspace !== "studio" && workspace !== "intelligence"}><BattleStudio key={source} active={workspace === "studio" || workspace === "intelligence"} arenaStatus={status} manualSeek={manualSeek} fen={board.fen()} moves={history} ply={ply ?? history.length} replay={ply !== null} onSeek={seek} /></div>
      <div hidden={workspace !== "development"}><AcademyDrill openStudy={openStudy} /><a href="#import-review">Open game review</a></div>
      <div hidden={workspace !== "tournament"}><Tournament /></div>
      <div hidden={workspace !== "review"}><ValidationLab arenaPgn={arenaPgn} openStudy={openStudy} fen={board.fen()} /></div>
      <section className="chess-game-panel" hidden={workspace !== "records"} aria-label="Saved games">
        <h2>Saved games</h2>
        <p>Open a recent game as a study or return to Play to restore the game saved on this device.</p>
        <a href="#play">Go to device save controls</a>
        {archiveError && <p className="chess-error" role="alert">{archiveError}</p>}
        {!archive.length && <p>Completed games appear here after starting a rematch.</p>}
          {!!archive.length && <details>
            <summary>Recent games · this tab</summary>
            {archive.map((pgn, index) => <button key={index} onClick={() => {
              setArchiveError("");
              try {
                const past = new Chess();
                past.loadPgn(pgn);
                openStudy(past, past.history().length ? 0 : null);
              } catch { setArchiveError("This record could not be opened."); }
            }}>{index + 1} · {pgn.includes(opponent) ? opponent : "Two players"} · {pgn.trim().split(/\s+/).at(-1)}</button>)}
          </details>}
      </section>
      </div>
      <footer className="chess-end">
        <Link to="/product/max-chess">About MAX-CHESS</Link>
        <Link to="/games">← Back to games</Link>
      </footer>
    </div>
  );
}
