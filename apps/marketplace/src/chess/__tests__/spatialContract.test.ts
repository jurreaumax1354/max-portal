import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { decodePosition, destinations, position } from "../spatialContract";

describe("Arena → Portal-OS1 position contract", () => {
  it("isolates inspection, excludes private metadata and restores move provenance", () => {
    const source = new Chess();
    source.setHeader("White", "Private player");
    source.move("e4");
    source.setComment("Private notes");
    const frame = { ...position(source, "d7", false), sequence: 1 };
    expect(JSON.stringify(frame)).not.toContain("Private");
    const view = decodePosition(structuredClone(frame), 0)!;
    expect(view.move).toMatchObject({ from: "e2", to: "e4", san: "e4" });
    expect(destinations(view.game, view.selected)).toEqual(["d6", "d5"]);
    view.game.move("d5");
    expect(source.history()).toEqual(["e4"]);
    expect(decodePosition(frame, 1)).toBeNull();
    expect(decodePosition({ ...frame, selected: "e4" }, 0)).toBeNull();
    expect(decodePosition({ ...frame, fen: new Chess().fen() }, 0)).toBeNull();
    expect(decodePosition({ ...frame, last: { ...frame.last, san: "Qh9" } }, 0)).toBeNull();
  });
  it.each([
    ["4k3/P7/8/8/8/8/8/4K3 w - - 0 1", "a8=Q+"],
    ["4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2", "exd6"],
    ["4k3/8/8/8/8/8/8/4K2R w K - 0 1", "O-O"],
  ])("replays special positions: %s", (fen, san) => {
    const source = new Chess(fen);
    source.move(san);
    const view = decodePosition({ ...position(source, null, true), sequence: 3 }, 1)!;
    expect(view.game.fen()).toBe(source.fen());
    expect(view.replay).toBe(true);
    expect(view.game.undo()?.san).toBe(san);
    expect(view.game.fen()).toBe(fen);
  });
});
