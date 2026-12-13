import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { flagshipMoves, pieceCareer, pressureShift } from "../battle";

describe("battle evidence", () => {
  it("describes directional pressure change and reverses when frame order reverses", () => {
    const game = new Chess();
    const move = game.move("e4");
    const forward = pressureShift(move.before, move.after);
    const reverse = pressureShift(move.after, move.before);
    expect(forward.squares).toHaveLength(64);
    expect(forward.squares.find(square => square.square === "d5")?.delta).toBe(1.4);
    expect(reverse.squares.find(square => square.square === "d5")?.delta).toBe(-1.4);
    expect(pressureShift(move.after, move.after).largest).toEqual([]);
  });

  it("tracks the actual knight through the showcase rather than another knight of the same color", () => {
    const sequence = flagshipMoves();
    expect(pieceCareer(sequence, 8)).toEqual(["g8", "Nf6", "Nxd5", "Nxc3"]);
    expect(pieceCareer(sequence, 9)).toEqual(["b2", "bxc3"]);
    expect(pieceCareer(sequence, 0)).toEqual([]);
  });

  it("traces a rook through castling before its first explicit move", () => {
    const game = new Chess("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    for (const san of ["O-O", "O-O-O", "Rf2"]) game.move(san);
    expect(pieceCareer(game.history({ verbose: true }), 3)).toEqual(["h1", "O-O (rook)", "Rf2"]);
  });
});
