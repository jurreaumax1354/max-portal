import { Chess } from "chess.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startStockfishAnalysis } from "../stockfishAnalysis";

class FakeWorker {
  onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
  onerror: Worker["onerror"] = null;
  onmessageerror: Worker["onmessageerror"] = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  emit(data: string) { this.onmessage?.({ data } as MessageEvent); }
}
const fen = new Chess().fen();
function start(worker: FakeWorker, overrides: Partial<{ depth: number; multiPV: number; timeoutMs: number }> = {}) {
  return startStockfishAnalysis(fen, { depth: 2, multiPV: 2, createWorker: () => worker, ...overrides });
}
function handshake(worker: FakeWorker) {
  worker.emit([
    "id name Stockfish test", "id author Test author",
    "option name Threads type spin default 1 min 1 max 1",
    "option name Hash type spin default 16 min 16 max 16",
    "option name UCI_Chess960 type check default false",
    "option name UCI_Variant type combo default chess var chess var atomic", "uciok",
  ].join("\n"));
  worker.emit("readyok");
}

afterEach(() => vi.useRealTimers());

describe("bounded Stockfish UCI adapter", () => {
  it("requests a position and retains verified legal lines, settings and engine identity", async () => {
    const worker = new FakeWorker(), task = start(worker);
    expect(worker.postMessage).toHaveBeenNthCalledWith(1, "uci");
    handshake(worker);
    expect(worker.postMessage.mock.calls.map(call => call[0])).toEqual([
      "uci", "setoption name MultiPV value 2", "isready", `position fen ${fen}`, "go depth 2",
    ]);
    worker.emit("info depth 2 multipv 1 score cp 24 nodes 500 pv e2e4 e7e5");
    worker.emit("info depth 2 multipv 2 score mate -3 upperbound nodes 500 pv d2d4 d7d5");
    worker.emit("bestmove e2e4 ponder e7e5");
    const result = await task.promise;
    expect(result).toMatchObject({ provider: "stockfish.js", packageVersion: "10.0.2", engine: "Stockfish test", author: "Test author", fen,
      settings: { depth: 2, multiPV: 2, threads: 1, hashMb: 16, variant: "chess", chess960: false }, configurationSource: "uci-reported-defaults-and-multipv", scorePerspective: "side-to-move", bestMove: "e2e4", lines: [
        { rank: 1, depth: 2, score: { type: "cp", value: 24, bound: "exact" }, moves: ["e2e4", "e7e5"] },
        { rank: 2, depth: 2, score: { type: "mate", value: -3, bound: "upper" }, moves: ["d2d4", "d7d5"] },
      ] });
    expect(Date.parse(result.completedAt)).toBeGreaterThanOrEqual(Date.parse(result.startedAt));
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it("rejects invalid FEN and unsupported resource settings before creating a worker", async () => {
    const createWorker = vi.fn(() => new FakeWorker());
    await expect(startStockfishAnalysis(`${fen}\nquit`, { depth: 1, multiPV: 1, createWorker }).promise).rejects.toThrow("position");
    // chess.js accepts whitespace-separated FEN fields, including newlines;
    // UCI input must remain a single command line.
    await expect(startStockfishAnalysis(fen.replace(" w ", "\nw "), { depth: 1, multiPV: 1, createWorker }).promise).rejects.toThrow("position");
    await expect(startStockfishAnalysis(fen, { depth: 99, multiPV: 1, createWorker }).promise).rejects.toThrow("settings");
    expect(createWorker).not.toHaveBeenCalled();
  });

  it("rejects an unidentified provider and never submits a position", async () => {
    const worker = new FakeWorker(), task = start(worker);
    worker.emit("id name Unknown\nuciok");
    await expect(task.promise).rejects.toThrow("identify");
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it("rejects missing fixed settings before sending a position", async () => {
    const worker = new FakeWorker(), task = start(worker);
    worker.emit("id name Stockfish test\nuciok");
    await expect(task.promise).rejects.toThrow("required standard-chess settings");
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it.each([
    ["illegal continuation", "info depth 2 multipv 1 score cp 24 pv e2e4 e7e4", "bestmove e2e4"],
    ["mismatched best move", "info depth 2 multipv 1 score cp 24 pv e2e4 e7e5", "bestmove d2d4"],
    ["incomplete depth", "info depth 1 multipv 1 score cp 24 pv e2e4", "bestmove e2e4"],
    ["contradictory bounds", "info depth 2 multipv 1 score cp 24 lowerbound upperbound pv e2e4", "bestmove e2e4"],
  ])("rejects %s instead of displaying it as evidence", async (_name, info, best) => {
    const worker = new FakeWorker(), task = start(worker);
    handshake(worker); worker.emit(info); worker.emit(best);
    await expect(task.promise).rejects.toThrow("incomplete or invalid");
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it("cancels an in-flight search and ignores late messages", async () => {
    const worker = new FakeWorker(), task = start(worker);
    handshake(worker); task.cancel();
    await expect(task.promise).rejects.toThrow("cancelled");
    worker.emit("info depth 2 score cp 1 pv e2e4");
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it("terminates a stalled provider after the configured timeout", async () => {
    vi.useFakeTimers();
    const worker = new FakeWorker(), task = start(worker, { timeoutMs: 50 });
    const failure = expect(task.promise).rejects.toThrow("did not finish in time");
    await vi.advanceTimersByTimeAsync(50);
    await failure;
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it("reports worker failures and cleans up", async () => {
    const worker = new FakeWorker(), task = start(worker);
    worker.onerror?.call(worker as unknown as AbstractWorker, {} as ErrorEvent);
    await expect(task.promise).rejects.toThrow("stopped unexpectedly");
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});
