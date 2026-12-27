// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { Chess } from "chess.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import StockfishAnalysis from "../StockfishAnalysis";
import { startStockfishAnalysis, type StockfishEvidence } from "../stockfishAnalysis";

vi.mock("../stockfishAnalysis", () => ({ startStockfishAnalysis: vi.fn() }));
const start = vi.mocked(startStockfishAnalysis);
let host: HTMLElement;
let root: ReturnType<typeof createRoot>;
const fen = new Chess().fen();
const result: StockfishEvidence = { provider: "stockfish.js", packageVersion: "10.0.2", engine: "Stockfish fixture", author: null, fen,
  settings: { depth: 1, multiPV: 1, threads: 1, hashMb: 16, variant: "chess", chess960: false }, configurationSource: "uci-reported-defaults-and-multipv", scorePerspective: "side-to-move", startedAt: "2026-01-01T00:00:00.000Z", completedAt: "2026-01-01T00:00:01.000Z",
  bestMove: "e2e4", lines: [{ rank: 1, depth: 1, score: { type: "cp", value: 12, bound: "upper" }, moves: ["e2e4"] }] };
function button(label: string) {
  const found = [...host.querySelectorAll("button")].find(item => item.textContent?.includes(label));
  if (!found) throw Error(`Missing ${label}`);
  return found;
}
beforeEach(() => {
  host = document.createElement("main"); document.body.append(host); root = createRoot(host);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

it("keeps analysis and disconnected capabilities disabled until a real provider check succeeds", async () => {
  let resolve!: (value: StockfishEvidence) => void;
  const promise = new Promise<StockfishEvidence>(done => { resolve = done; });
  const cancel = vi.fn();
  start.mockReturnValue({ promise, cancel });
  act(() => root.render(createElement(StockfishAnalysis, { fen, active: true })));
  expect(host.textContent).toContain("GREY · Not checked");
  expect(button("Analyse this position").disabled).toBe(true);
  expect(button("Historical MAX-QGA scoring unavailable").disabled).toBe(true);
  expect(button("BEEMAX staff operations unavailable").disabled).toBe(true);
  act(() => { button("Check Stockfish").click(); button("Check Stockfish").click(); });
  expect(start).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain("AMBER · Checking");
  expect(button("Analyse this position").disabled).toBe(true);
  await act(async () => { resolve(result); await promise; });
  expect(host.textContent).toContain("GREEN · Verified locally");
  expect(host.textContent).toContain("Stockfish fixture");
  expect(host.textContent).toContain("≤ 12 cp");
  expect(button("Analyse this position").disabled).toBe(false);
  expect(start).toHaveBeenCalledWith(fen, expect.objectContaining({ depth: 1, multiPV: 1 }));
});

it("reports failure, then discards an in-flight result after the position changes", async () => {
  let reject!: (reason: Error) => void;
  const failure = new Promise<StockfishEvidence>((_, fail) => { reject = fail; });
  start.mockReturnValueOnce({ promise: failure, cancel: vi.fn() });
  act(() => root.render(createElement(StockfishAnalysis, { fen, active: true })));
  act(() => button("Check Stockfish").click());
  await act(async () => { reject(new Error("Provider failed")); await failure.catch(() => {}); });
  expect(host.textContent).toContain("RED · Failed");
  expect(button("Analyse this position").disabled).toBe(true);
  let resolve!: (value: StockfishEvidence) => void;
  const pending = new Promise<StockfishEvidence>(done => { resolve = done; });
  const cancel = vi.fn();
  start.mockReturnValueOnce({ promise: pending, cancel });
  act(() => button("Retry provider check").click());
  const next = new Chess(); next.move("e4");
  act(() => root.render(createElement(StockfishAnalysis, { fen: next.fen(), active: true })));
  expect(cancel).toHaveBeenCalledOnce();
  await act(async () => { resolve(result); await pending; });
  expect(host.textContent).not.toContain("Stockfish fixture");
  expect(button("Analyse this position").disabled).toBe(true);
});

it("does not label a finished position as a provider failure", () => {
  act(() => root.render(createElement(StockfishAnalysis, { fen: "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1", active: true })));
  expect(button("Check Stockfish").disabled).toBe(true);
  expect(button("Analyse this position").disabled).toBe(true);
  expect(host.textContent).toContain("Analysis is unavailable for this position.");
  expect(host.textContent).toContain("GREY · Not checked");
  expect(start).not.toHaveBeenCalled();
});

it("routes a customer comparison through the bounded worker and previews only its validated line", async () => {
  const preview = vi.fn();
  const promise = Promise.resolve({ ...result, settings: { ...result.settings, depth: 6, multiPV: 3 },
    lines: [{ ...result.lines[0], depth: 6, moves: ["e2e4", "c7c5"] }] });
  start.mockReturnValue({ promise, cancel: vi.fn() });
  act(() => root.render(createElement(StockfishAnalysis, { fen, active: true, preview })));
  await act(async () => { button("Compare candidates").click(); await promise; });
  expect(start).toHaveBeenCalledWith(fen, expect.objectContaining({ depth: 6, multiPV: 3 }));
  expect(host.textContent).toContain("Local interpretation");
  expect(host.textContent).toContain("pawn from e2 to e4");
  expect(host.textContent).toContain("reconstructed workbook (1)");
  act(() => button("Explore e4 in 3D").click());
  expect(preview).toHaveBeenCalledWith(["e4", "c5"]);
  act(() => button("Clear comparison history").click());
  expect(host.textContent).toContain("reconstructed workbook (0)");
});

it("disables further comparison on engine failure and lets the user retry verification", async () => {
  const promise = Promise.reject(Error("Timed out"));
  start.mockReturnValue({ promise, cancel: vi.fn() });
  act(() => root.render(createElement(StockfishAnalysis, { fen, active: true })));
  await act(async () => { button("Compare candidates").click(); await promise.catch(() => {}); });
  expect(button("Compare candidates").disabled).toBe(true);
  expect(button("Retry provider check").disabled).toBe(false);
  expect(host.textContent).not.toContain("Local interpretation");
  expect(host.textContent).toContain("Timed out");
});
