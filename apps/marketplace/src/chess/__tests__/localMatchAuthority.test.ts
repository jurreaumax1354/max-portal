import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { createLocalMatchAuthority, type MoveCommand, type SyntheticPlayer } from "../localMatchAuthority";

function value<T>(result: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!result.ok) throw Error(result.code);
  return result.value;
}

function fixture() {
  const { authority, players } = createLocalMatchAuthority(["one", "two", "three"]);
  const white = players.get("one")!;
  const black = players.get("two")!;
  const third = players.get("three")!;
  const waiting = value(authority.create(white));
  const id = waiting.matchId;
  const join = () => value(authority.join(id, black));
  const read = () => value(authority.reconnect(id, white));
  const command = (player: SyntheticPlayer, commandId: string, expectedVersion: number, san: string): MoveCommand =>
    ({ commandId, matchId: id, playerId: player.playerId, expectedVersion, san });
  return { authority, white, black, third, waiting, id, join, read, command };
}

describe("local two-player match authority", () => {
  it("creates distinct matches with the authoritative standard position and no turn until joined", () => {
    const f = fixture();
    expect(f.waiting).toMatchObject({ status: "waiting", version: 0, seats: { w: "one", b: null },
      turn: null, fen: new Chess().fen(), initialFen: new Chess().fen(), history: [] });
    expect(value(f.authority.create(f.white)).matchId).not.toBe(f.id);
    const separate = fixture();
    expect(separate.id).not.toBe(f.id);
    expect(separate.authority.create(f.white)).toEqual({ ok: false, code: "unknown-player" });
  });

  it("assigns White and Black once, rejecting self join, repeat join and a third seat", () => {
    const f = fixture();
    expect(f.authority.join(f.id, f.white)).toEqual({ ok: false, code: "invalid-assignment" });
    expect(f.read()).toEqual(f.waiting);
    const active = f.join();
    expect(active).toMatchObject({ status: "active", version: 1, seats: { w: "one", b: "two" }, turn: "w" });
    expect(f.authority.join(f.id, f.black)).toEqual({ ok: false, code: "invalid-assignment" });
    expect(f.authority.join(f.id, f.third)).toEqual({ ok: false, code: "match-full" });
    expect(f.read()).toEqual(active);
  });

  it("rejects moves while waiting without changing the board", () => {
    const f = fixture();
    expect(f.authority.move(f.white, f.command(f.white, "wait", 0, "e4"))).toEqual({ ok: false, code: "not-ready" });
    expect(f.read()).toEqual(f.waiting);
  });

  it("applies legal SAN and retains canonical FEN and ordered moves, ignoring client-supplied board state", () => {
    const f = fixture();
    f.join();
    const request = { ...f.command(f.white, "first", 1, "e4"), fen: "client supplied" };
    const first = value(f.authority.move(f.white, request));
    const board = new Chess();
    board.move("e4");
    expect(first).toMatchObject({ version: 2, turn: "b", fen: board.fen(), history: [
      { ply: 1, version: 2, commandId: "first", side: "w", playerId: "one", san: "e4", fen: board.fen() },
    ] });
    const second = value(f.authority.move(f.black, f.command(f.black, "second", 2, "c5")));
    board.move("c5");
    expect(second.fen).toBe(board.fen());
    expect(second.history.map(move => [move.ply, move.san])).toEqual([[1, "e4"], [2, "c5"]]);
    expect(second.turn).toBe("w");
  });

  it.each([
    "unknown-match", "unknown-player", "invalid-assignment", "out-of-turn",
    "illegal-move", "stale-version", "invalid-command",
  ] as const)("rejects %s without a state change", code => {
    const f = fixture();
    const original = f.join();
    let actor = f.white;
    let command = f.command(f.white, "first", 1, "e4");
    switch (code) {
      case "unknown-match": command = { ...command, matchId: "missing" }; break;
      case "unknown-player": actor = { playerId: "one" }; break;
      case "invalid-assignment": command = { ...command, playerId: f.black.playerId }; break;
      case "out-of-turn": actor = f.black; command = f.command(f.black, "first", 1, "e5"); break;
      case "illegal-move": command = { ...command, san: "e5" }; break;
      case "stale-version": command = { ...command, expectedVersion: 0 }; break;
      case "invalid-command": command = { ...command, commandId: "" }; break;
    }
    expect(f.authority.move(actor, command)).toEqual({ ok: false, code });
    expect(f.read()).toEqual(original);
    expect(value(f.authority.move(f.white, f.command(f.white, "first", 1, "e4"))).version).toBe(2);
  });

  it("restores both players, preserves turn and rejects disconnected and duplicate commands", () => {
    const f = fixture();
    f.join();
    const first = f.command(f.white, "first", 1, "e4");
    const saved = value(f.authority.move(f.white, first));
    value(f.authority.disconnect(f.id, f.white));
    value(f.authority.disconnect(f.id, f.black));
    expect(f.authority.move(f.black, f.command(f.black, "second", 2, "e5"))).toEqual({ ok: false, code: "not-connected" });
    expect(f.authority.reconnect(f.id, { playerId: "two" })).toEqual({ ok: false, code: "unknown-player" });
    expect(f.authority.reconnect(f.id, f.third)).toEqual({ ok: false, code: "invalid-assignment" });
    expect(value(f.authority.reconnect(f.id, f.black))).toEqual(saved);
    expect(f.read()).toEqual(saved);
    expect(f.authority.move(f.white, first)).toEqual({ ok: false, code: "duplicate-command" });
    expect(f.read()).toEqual(saved);
    expect(value(f.authority.move(f.black, f.command(f.black, "second", 2, "e5"))).turn).toBe("w");
  });

  it("returns detached snapshots so presentation cannot overwrite the authority", () => {
    const f = fixture();
    f.join();
    const snapshot = value(f.authority.move(f.white, f.command(f.white, "first", 1, "e4")));
    const expected = structuredClone(snapshot);
    Object.assign(snapshot, { fen: "wrong", version: 100 });
    Object.assign(snapshot.seats, { b: "wrong" });
    Object.assign(snapshot.history[0], { san: "wrong" });
    expect(f.read()).toEqual(expected);
  });

  it("rejects competing commands from the same version and keeps command IDs unique across matches", () => {
    const f = fixture();
    f.join();
    const first = value(f.authority.move(f.white, f.command(f.white, "used", 1, "e4")));
    expect(f.authority.move(f.white, f.command(f.white, "other", 1, "d4"))).toEqual({ ok: false, code: "stale-version" });
    const other = value(f.authority.create(f.white));
    value(f.authority.join(other.matchId, f.black));
    const attempt = { ...f.command(f.white, "used", 1, "d4"), matchId: other.matchId };
    expect(f.authority.move(f.white, attempt)).toEqual({ ok: false, code: "duplicate-command" });
    expect(f.read()).toEqual(first);
    expect(value(f.authority.reconnect(other.matchId, f.white)).history).toEqual([]);
  });

  it("completes on checkmate and cannot reopen through reconnection", () => {
    const f = fixture();
    let state = f.join();
    for (const [i, san] of ["f3", "e5", "g4", "Qh4#"].entries()) {
      const actor = i % 2 ? f.black : f.white;
      state = value(f.authority.move(actor, f.command(actor, "mate-" + i, state.version, san)));
    }
    expect(state).toMatchObject({ status: "completed", turn: null, outcome: { result: "0-1", reason: "Checkmate" } });
    expect(value(f.authority.reconnect(f.id, f.black))).toEqual(state);
    expect(f.authority.move(f.white, f.command(f.white, "too-late", state.version, "h3")))
      .toEqual({ ok: false, code: "match-completed" });
    expect(f.read()).toEqual(state);
  });

  it("uses full history for automatic fivefold repetition rather than ending on a threefold claim", () => {
    const f = fixture();
    let state = f.join();
    for (let i = 0; i < 16; i++) {
      const actor = i % 2 ? f.black : f.white;
      state = value(f.authority.move(actor, f.command(actor, "repeat-" + i, state.version, ["Nf3", "Nf6", "Ng1", "Ng8"][i % 4])));
      expect(state.status).toBe(i === 15 ? "completed" : "active");
    }
    expect(state.outcome).toEqual({ result: "1/2-1/2", reason: "Fivefold repetition" });
  });
});
