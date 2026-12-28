import { describe, expect, it } from "vitest";
import { ChessGame, ChessDomainError } from "../src/index.js";

describe("MAX-CHESS core domain", () => {
  it("starts with 20 legal moves", () => {
    const game = new ChessGame();
    expect(game.legalMoves()).toHaveLength(20);
  });

  it("rejects illegal moves without changing the position", () => {
    const game = new ChessGame();
    const before = game.fen();
    expect(() => game.play({ from: "e2", to: "e5" })).toThrow(ChessDomainError);
    expect(game.fen()).toBe(before);
  });

  it("detects checkmate and result", () => {
    const game = new ChessGame();
    game.play({ from: "f2", to: "f3" });
    game.play({ from: "e7", to: "e5" });
    game.play({ from: "g2", to: "g4" });
    game.play({ from: "d8", to: "h4" });
    expect(game.status()).toBe("checkmate");
    expect(game.result()).toBe("0-1");
  });

  it("detects stalemate", () => {
    const game = new ChessGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(game.status()).toBe("stalemate");
    expect(game.result()).toBe("1/2-1/2");
  });

  it("offers castling when legal", () => {
    const game = new ChessGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    expect(game.legalMoves("e1").some((move) => move.flags.includes("k"))).toBe(true);
    expect(game.legalMoves("e1").some((move) => move.flags.includes("q"))).toBe(true);
  });

  it("handles en passant", () => {
    const game = new ChessGame();
    game.play({ from: "e2", to: "e4" });
    game.play({ from: "a7", to: "a6" });
    game.play({ from: "e4", to: "e5" });
    game.play({ from: "d7", to: "d5" });
    const ep = game.legalMoves("e5").find((move) => move.to === "d6");
    expect(ep).toBeDefined();
    expect(ep?.flags.includes("e")).toBe(true);
  });

  it("supports promotion", () => {
    const game = new ChessGame("7k/P7/8/8/8/8/8/7K w - - 0 1");
    const promoted = game.play({ from: "a7", to: "a8", promotion: "n" });
    expect(promoted.promotion).toBe("n");
    expect(game.fen().startsWith("N6k/")).toBe(true);
  });

  it("round-trips PGN and replays every position", () => {
    const game = new ChessGame();
    game.play({ from: "e2", to: "e4" });
    game.play({ from: "e7", to: "e5" });
    game.play({ from: "g1", to: "f3" });

    const imported = ChessGame.fromPgn(game.pgn());
    expect(imported.fen()).toBe(game.fen());
    expect(game.replay()).toHaveLength(3);
    expect(game.replay().at(-1)?.fen).toBe(game.fen());
  });

  it("validates FEN input", () => {
    expect(ChessGame.validateFen("not-a-fen").ok).toBe(false);
    expect(() => new ChessGame("not-a-fen")).toThrow(ChessDomainError);
  });
});
