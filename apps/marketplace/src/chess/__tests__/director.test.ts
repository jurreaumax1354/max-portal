import { Chess } from "chess.js";
import { expect, it } from "vitest";
import { direct } from "../director";
import { buildEvents } from "../events";
import { replayAt } from "../study";

function film(line: string, fen?: string) {
  const game = new Chess(fen);
  const events = buildEvents(
    line.split(" ").map((san) => game.move(san, { strict: true })),
    "study",
  );
  return direct(events);
}

it("waits for a stable structural change, independent of the move number", () => {
  const line = "Nf3 Nf6 Nc3 Nc6 e4";
  const frames = film(line);
  expect(frames[3].phase).toBe("Development");
  expect(frames[4]).toMatchObject({ phase: "Middlegame", transition: true });
  const later = film(line, new Chess().fen().replace(/ 1$/, " 79"));
  expect(later.map((e) => e.phase)).toEqual(frames.map((e) => e.phase));
  expect(film("Nc3", "rnbqkbnr/8/8/8/8/8/8/RNBQKBNR w KQkq - 0 1")[0].phase).toBe("Unclear");
});

it("distinguishes paired exchanges from a single capture and a mate marker from phase", () => {
  const exchange = film("e4 d5 exd5 Nf6 Nc3 Nxd5 Nf3 Nxc3 bxc3 e6");
  expect(exchange[2]).toMatchObject({ phase: "Development", pivot: false });
  expect(exchange[9].phase).toBe("Simplification");
  const mate = film("f3 e5 g4 Qh4#")[3];
  expect(mate).toMatchObject({ phase: "Development", check: true, pivot: true });
  expect(mate.observations).toContainEqual(
    expect.objectContaining({ kind: "candidate", counterevidence: expect.any(String) }),
  );
  expect(mate.observations).toContainEqual({ kind: "narrative", text: mate.caption });
});

it("keeps missing replies unknown and distinguishes an interruption, escape and possible conversion", () => {
  const threat = (line: string) => film(`e4 d5${line}`)[1].reply;
  expect(threat("")).toMatchObject({ kind: "calculation", text: expect.stringMatching(/unknown/i) });
  expect(threat(" Nf3")).toMatchObject({ kind: "calculation", text: expect.stringMatching(/unknown/i) });
  expect(threat(" exd5")).toMatchObject({ kind: "fact", text: expect.stringContaining("exd5") });
  expect(threat(" e5")).toMatchObject({ kind: "fact", text: expect.stringContaining("e5") });
  expect(threat(" Nf3 dxe4")).toMatchObject({
    kind: "candidate",
    text: expect.stringContaining("dxe4"),
    counterevidence: expect.any(String),
  });
});

it("mirrors pressure and material signs across sides without reversing mover relief", () => {
  const white = film("e4 d5 exd5");
  const black = film("e5 d4 exd4", new Chess().fen().replace(" w ", " b "));
  white.forEach((event, i) => {
    expect(event.delta).toBeCloseTo(-black[i].delta);
    expect(event.material).toBeCloseTo(-black[i].material);
    expect(event.relief).toBe(black[i].relief);
    expect(event.phase).toBe(black[i].phase);
  });
});

it("links a promoted piece to its pawn across endgame replays without rewriting earlier evidence", () => {
  const game = new Chess("7k/P7/8/8/8/8/8/7K w - - 0 37");
  const moves = ["a8=Q+", "Kh7", "Qe4+"].map((san) => game.move(san));
  const events = buildEvents(moves, "promotion");
  const source = JSON.stringify(events);
  const frames = direct(events);
  for (const frame of frames) {
    expect(frame.phase).toBe("Endgame");
    expect(replayAt(moves, frame.ply).fen()).toBe(frame.after);
    expect(replayAt(moves, frame.ply - 1).fen()).toBe(frame.before);
  }
  expect(frames[2]).toMatchObject({ lineage: "wp@a7", piece: "q", material: 9 });
  expect(direct(events)).toEqual(frames);
  expect(JSON.stringify(events)).toBe(source);
});

it("keeps a conversion candidate when castling leaves the original target in place", () => {
  const frames = film("e4 O-O exd5", "4k2r/8/8/3p4/8/8/4P3/4K3 w k - 0 1");
  expect(frames[0].reply).toMatchObject({kind: "candidate", text: expect.stringContaining("exd5"), counterevidence: expect.any(String)});
  const escape = film("Rh2 O-O", "4k2r/8/8/8/8/8/8/4K2R w k - 0 1");
  expect(escape[0].reply).toMatchObject({kind: "fact", text: expect.stringContaining("moved away")});
});
