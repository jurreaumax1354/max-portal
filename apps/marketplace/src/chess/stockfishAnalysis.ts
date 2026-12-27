import { Chess, validateFen } from "chess.js";

export type StockfishLine = {
  rank: number;
  depth: number;
  score: { type: "cp" | "mate"; value: number; bound: "exact" | "lower" | "upper" };
  moves: string[];
};

export type StockfishEvidence = {
  provider: "stockfish.js";
  packageVersion: "10.0.2";
  engine: string;
  author: string | null;
  fen: string;
  settings: { depth: number; multiPV: number; threads: 1; hashMb: 16; variant: "chess"; chess960: false };
  configurationSource: "uci-reported-defaults-and-multipv";
  scorePerspective: "side-to-move";
  startedAt: string;
  completedAt: string;
  bestMove: string;
  lines: StockfishLine[];
};

type WorkerPort = Pick<Worker, "postMessage" | "terminate" | "onmessage" | "onerror" | "onmessageerror">;
type Options = { depth: number; multiPV: number; createWorker: () => WorkerPort; timeoutMs?: number };

function legalLine(fen: string, moves: string[]): boolean {
  try {
    const board = new Chess(fen);
    for (const move of moves) {
      if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) return false;
      board.move({ from: move.slice(0, 2), to: move.slice(2, 4), ...(move[4] ? { promotion: move[4] } : {}) });
    }
    return moves.length > 0;
  } catch { return false; }
}

function parseInfo(text: string, fen: string, maxLines: number): StockfishLine | null {
  const parts = text.trim().split(/\s+/);
  if (parts[0] !== "info") return null;
  const depthIndex = parts.indexOf("depth"), rankIndex = parts.indexOf("multipv");
  const scoreIndex = parts.indexOf("score"), pvIndex = parts.indexOf("pv");
  if (depthIndex < 0 || scoreIndex < 0 || pvIndex < 0) return null;
  const depth = Number(parts[depthIndex + 1]), rank = rankIndex < 0 ? 1 : Number(parts[rankIndex + 1]);
  const type = parts[scoreIndex + 1], value = Number(parts[scoreIndex + 2]);
  if (!Number.isInteger(depth) || depth < 1 || !Number.isInteger(rank) || rank < 1 || rank > maxLines ||
      (type !== "cp" && type !== "mate") || !Number.isSafeInteger(value) ||
      (parts.includes("lowerbound") && parts.includes("upperbound"))) return null;
  const moves = parts.slice(pvIndex + 1);
  if (!legalLine(fen, moves)) return null;
  const bound = parts.includes("lowerbound") ? "lower" : parts.includes("upperbound") ? "upper" : "exact";
  return { rank, depth, score: { type, value, bound }, moves };
}

/** Run one bounded, local UCI analysis. The returned evidence is not a MAX-QGA result. */
export function startStockfishAnalysis(fen: string, options: Options): { promise: Promise<StockfishEvidence>; cancel: () => void } {
  let worker: WorkerPort | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rejectPending: ((reason: Error) => void) | undefined;
  let settled = false;
  const cleanup = () => {
    if (timer !== undefined) clearTimeout(timer);
    if (worker) { worker.onmessage = null; worker.onerror = null; worker.onmessageerror = null; worker.terminate(); }
  };
  const fail = (message: string) => {
    if (settled) return;
    settled = true; cleanup(); rejectPending?.(new Error(message));
  };
  const promise = new Promise<StockfishEvidence>((resolve, reject) => {
    rejectPending = reject;
    if (fen.length > 120 || !/^[A-Za-z0-9/ -]+$/.test(fen) || !validateFen(fen).ok || new Chess(fen).isGameOver()) {
      fail("This position cannot be analysed."); return;
    }
    if (!Number.isInteger(options.depth) || options.depth < 1 || options.depth > 8 ||
        !Number.isInteger(options.multiPV) || options.multiPV < 1 || options.multiPV > 3) {
      fail("Unsupported analysis settings."); return;
    }
    const startedAt = new Date().toISOString();
    let engine = "", author: string | null = null, stage: "uci" | "ready" | "search" = "uci";
    const fixedOptions = new Set<string>();
    const lines = new Map<number, StockfishLine>();
    try { worker = options.createWorker(); } catch { fail("Stockfish could not be started on this device."); return; }
    timer = setTimeout(() => fail("Stockfish did not finish in time. Try again."), options.timeoutMs ?? 20000);
    worker.onerror = () => fail("Stockfish stopped unexpectedly. Try again.");
    worker.onmessageerror = () => fail("Stockfish returned an unreadable response.");
    worker.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (settled || typeof data !== "string" || data.length > 10000) return;
      for (const raw of data.split(/\r?\n/)) {
        const text = raw.trim();
        if (stage === "uci" && text.startsWith("id name ")) engine = text.slice(8).trim();
        if (stage === "uci" && text.startsWith("id author ")) author = text.slice(10).trim() || null;
        if (stage === "uci" && /^option name Threads type spin default 1 min 1 max 1$/i.test(text)) fixedOptions.add("threads");
        if (stage === "uci" && /^option name Hash type spin default 16 min 16 max 16$/i.test(text)) fixedOptions.add("hash");
        if (stage === "uci" && /^option name UCI_Chess960 type check default false$/i.test(text)) fixedOptions.add("chess960");
        if (stage === "uci" && /^option name UCI_Variant type combo default chess(?:\s|$)/i.test(text)) fixedOptions.add("variant");
        if (stage === "uci" && text === "uciok") {
          if (!/^stockfish\b/i.test(engine) || engine.length > 160 || (author && author.length > 300)) { fail("The analysis provider did not identify itself as Stockfish."); return; }
          if (fixedOptions.size !== 4) { fail("Stockfish did not report the required standard-chess settings."); return; }
          stage = "ready";
          try {
            // This single-threaded port hangs if Threads is set, even to 1.
            // Retain and verify its fixed UCI-reported defaults instead.
            worker?.postMessage(`setoption name MultiPV value ${options.multiPV}`);
            worker?.postMessage("isready");
          } catch { fail("Stockfish could not be prepared. Try again."); return; }
        } else if (stage === "ready" && text === "readyok") {
          stage = "search";
          try {
            worker?.postMessage(`position fen ${fen}`);
            worker?.postMessage(`go depth ${options.depth}`);
          } catch { fail("Stockfish could not analyse this position. Try again."); return; }
        } else if (stage === "search" && text.startsWith("info ")) {
          const line = parseInfo(text, fen, options.multiPV);
          const previous = line && lines.get(line.rank);
          if (line && (!previous || line.depth >= previous.depth)) lines.set(line.rank, line);
        } else if (stage === "search" && text.startsWith("bestmove ")) {
          const bestMove = text.split(/\s+/)[1];
          const candidates = [...lines.values()].filter(line => line.depth >= options.depth).sort((a, b) => a.rank - b.rank);
          if (!bestMove || !legalLine(fen, [bestMove]) || !candidates.length ||
              candidates[0].rank !== 1 || candidates[0].moves[0] !== bestMove) {
            fail("Stockfish returned an incomplete or invalid analysis."); return;
          }
          settled = true; cleanup();
          resolve({ provider: "stockfish.js", packageVersion: "10.0.2", engine, author, fen, settings: { depth: options.depth, multiPV: options.multiPV, threads: 1, hashMb: 16, variant: "chess", chess960: false }, configurationSource: "uci-reported-defaults-and-multipv", scorePerspective: "side-to-move",
            startedAt, completedAt: new Date().toISOString(), bestMove, lines: candidates });
          return;
        }
      }
    };
    try { worker.postMessage("uci"); } catch { fail("Stockfish could not be started on this device."); }
  });
  return { promise, cancel: () => fail("Analysis cancelled.") };
}
