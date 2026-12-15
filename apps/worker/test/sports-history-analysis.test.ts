import { it, expect } from "vitest";
import {
  history,
  deletionSensitivity,
  type GameMeasure,
} from "../../../services/sports-data/nfl-history";
import { snap } from "./sports-geometry.fixture";
import {
  geometry,
  type Sample,
} from "../../../services/sports-data/nfl-geometry";
import { matchGeometry } from "../../../services/sports-data/nfl-matched";
function samples(n: number, high: number, low: number, down = 1) {
  return [
    ["x", "h"],
    ["a", "y"],
    ["y", "a"],
    ["h", "x"],
  ].flatMap(([off, def], j) =>
    Array.from({ length: n }, (_, i): Sample => ({
      gameId: "prior-" + down,
      reference: `${down}/${j}/${i}`,
      hash: "synthetic",
      observation: "fixture",
      play: {
        ...snap(i, off, def),
        down,
        distance: 5,
        before: [0, 0],
        pressure: i < (j < 2 ? high : low),
      },
    })),
  );
}
function game(id: string, rows = samples(4, 3, 1), opponent = id): GameMeasure {
  const { metric, strata, reason } = matchGeometry(geometry(rows, "h", "a"))[0];
  return {
    game: id,
    opponent,
    metric,
    strata,
    reason,
    cutoff: "2099-01-01T16:00:00.000Z",
    focal: "h",
    packets: [`prior-${id}`],
    dossierId: `fixture-${id}`,
  };
}
const a = game("a"),
  b = game("b"),
  c = game("c");
it("requires distinct games, opponents and independent packet identities", () => {
  for (const duplicate of [
    a,
    { ...a, opponent: "z" },
    { ...b, focal: "q" },
    { ...b, packets: a.packets },
  ])
    expect(() => history([a, duplicate])).toThrow();
  expect(history([a, { ...b, opponent: "a" }]).classification).toBe(
    "INSUFFICIENT_MULTI_GAME_SUPPORT",
  );
  expect(
    history([a, b]).leaveOneOut.every(
      (x) => x.status === "INSUFFICIENT_SUPPORT",
    ),
  ).toBe(true);
});
it("separates opportunity weighting from game weighting, stable across opponents and order", () => {
  const big = game("c", samples(12, 6, 0));
  const h = history([big, b, a]);
  expect(h).toEqual(history([a, b, big]));
  expect(h.classification).toBe("ROBUST_ACROSS_GAMES");
  expect(h.aggregate.pooled?.values[0]).toBe(0.6);
  expect(h.equalGame?.values[0]).toBeCloseTo(2 / 3);
  expect(h.leaveOneOut.every((x) => x.status === "SAME_DIRECTION")).toBe(true);
});
it("finds concentration and disappearance by opponent and a dominant game", () => {
  const h = history([
    a,
    game("b", samples(4, 2, 2)),
    game("c", samples(4, 2, 2)),
  ]);
  expect(h.classification).toBe("OPPONENT_DEPENDENT");
  expect(h.byOpponent.map((o) => o.matched?.direction)).toEqual([1, 0, 0]);
  expect(h.leaveOneOut[0].status).toBe("DIRECTION_CHANGED");
});
it("withholds stability for disagreement within an opponent", () => {
  const h = history([a, b, game("c", samples(4, 1, 3), "a")]);
  expect(h.classification).toBe("MIXED_OR_UNSTABLE");
  expect(h.perGame[2].matched?.direction).toBe(-1);
});
it("reports opposing contexts and loss of non-shared exposure", () => {
  const rows = [...samples(6, 5, 1), ...samples(2, 0, 2, 2)];
  const h = history([
    game("a", [...rows, ...samples(8, 8, 0, 3)]),
    game("b", rows),
    game("c", rows),
  ]);
  expect(h.classification).toBe("CONTEXT_DEPENDENT");
  expect(h.contexts.map((c) => c.support)).toEqual([18, 6]);
  expect(h.aggregate.unmatched).toEqual([8, 8, 8, 8]);
});
it("does not pool disjoint support or unknown opportunities into an advantage", () => {
  const rows = samples(4, 3, 1);
  rows[0].play.rushOpportunity = null;
  for (const x of [game("c", rows), game("c", samples(4, 3, 1, 2))]) {
    const h = history([a, b, x]);
    expect(h.classification).toBe("INSUFFICIENT_MULTI_GAME_SUPPORT");
    expect(h.aggregate.matched).toBeNull();
  }
  expect(game("c", rows).strata[0].exposures).toEqual([3, 4, 4, 4]);
});
it.each([
  ["REMAINS", [3]],
  ["WEAKER", [0]],
  ["DISAPPEARED", [0, 1]],
  ["REVERSED", [0, 1, 2]],
  ["UNASSESSABLE", [0, 1, 2, 3]],
] as const)("explicit deletion: %s", (effect, indices) => {
  const mask = [0, 1].flatMap((j) => indices.map((i) => `1/${j}/${i}`));
  const out = deletionSensitivity(samples(4, 3, 2), "h", "a", "pressure", mask);
  expect(out.effect).toBe(effect);
  expect(out.mask).toEqual(mask);
  expect(out.after.strata[0].exposures[0]).toBe(4 - indices.length);
});
it("does not hide offsetting within-game context reversals behind a stable pooled direction", () => {
  const x = [...samples(6, 5, 1), ...samples(2, 0, 2, 2)];
  const y = [...samples(2, 0, 2), ...samples(6, 5, 1, 2)];
  const h = history([
    game("a", x),
    game("b", y),
    game("c", [...samples(4, 4, 0), ...samples(4, 4, 0, 2)]),
  ]);
  expect(h.contexts.every((c) => c.matched?.direction === 1)).toBe(true);
  expect(h.classification).toBe("CONTEXT_DEPENDENT");
});
