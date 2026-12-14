import { it, expect } from "vitest";
import {
  geometry,
  type Sample,
} from "../../../services/sports-data/nfl-geometry";
import { matchContexts } from "../../../services/sports-data/nfl-context";
import { snap } from "./sports-geometry.fixture";
// Synthetic counts per down. Each play contributes to one rush and one block.
function comparison(counts: number[][], unknown = false) {
  const rows: Sample[] = [];
  for (const [index, [events, n]] of counts.entries())
    for (let i = 0; i < n; i++) {
      const id = String(rows.length),
        play = snap(i, index < 2 ? "a" : "h", index < 2 ? "h" : "a");
      rows.push({
        reference: id,
        observation: id,
        gameId: "fixture",
        hash: id,
        play: {
          ...play,
          pressure: i < events,
          down: (index % 2) + 1,
          distance: 5,
          before: unknown ? null : [0, 0],
        },
      });
    }
  return matchContexts(geometry(rows, "h", "a")).find(
    (x) => x.metric === "pressure",
  )!;
}
it.each([
  [
    "RETAINED",
    [
      [2, 2],
      [1, 2],
      [1, 2],
      [0, 2],
    ],
  ],
  [
    "WEAKENED",
    [
      [8, 8],
      [1, 2],
      [1, 2],
      [0, 8],
    ],
  ],
  [
    "DISAPPEARED",
    [
      [8, 8],
      [0, 2],
      [2, 2],
      [0, 8],
    ],
  ],
  [
    "REVERSED",
    [
      [6, 8],
      [0, 2],
      [2, 2],
      [2, 8],
    ],
  ],
  [
    "INSUFFICIENT_SUPPORT",
    [
      [2, 2],
      [0, 0],
      [0, 0],
      [0, 2],
    ],
  ],
] as const)("matches pressure: %s", (expected, counts) => {
  const row = comparison(counts.map((c) => [...c]));
  expect(row.aggregate?.direction).toBe(1);
  expect(row.change).toBe(expected);
  expect(row.beneficiary).toBe(
    expected === "REVERSED"
      ? "a"
      : expected === "WEAKENED" || expected === "RETAINED"
        ? "h"
        : null,
  );
});
it("never matches two unknown score states", () => {
  const row = comparison(
    [
      [1, 1],
      [1, 1],
      [0, 1],
      [0, 1],
    ],
    true,
  );
  expect(row.matched).toBeNull();
  expect(row.strata[0].reason).toBe("unknown context");
});
