import { it, expect } from "vitest";
import {
  geometry,
  type Play,
  type Sample,
} from "../../../services/sports-data/nfl-geometry";
import { matchGeometry } from "../../../services/sports-data/nfl-matched";
import { snap } from "./sports-geometry.fixture";

// h defense and a offense have 8 high-context and 2 low-context snaps;
// the reverse has 2 and 8. Entries are event counts in those four cells.
function compare(counts: number[], edit?: (p: Play, index: number) => void) {
  const rows: Sample[] = [];
  for (const [index, [off, def]] of [
    ["hx", "h"],
    ["a", "ax"],
    ["ax", "a"],
    ["h", "hx"],
  ].entries()) {
    for (let i = 0; i < 10; i++) {
      const split = index < 2 ? 8 : 2,
        high = i < split;
      const p = snap(i, off, def);
      p.down = high ? 3 : 1;
      p.distance = high ? 9 : 1;
      p.before = high ? [0, 7] : [7, 0];
      p.pressure =
        (high ? i : i - split) < counts[(index < 2 ? 0 : 2) + (high ? 0 : 1)];
      p.yards = p.pressure ? 25 : 0;
      edit?.(p, index);
      rows.push({
        play: p,
        gameId: "fixture",
        reference: String(rows.length),
        hash: "",
        observation: "fixture",
      });
    }
  }
  return matchGeometry(geometry(rows, "h", "a"));
}
it.each([
  ["REMAINS", [8, 2, 0, 0], "h"],
  ["WEAKER", [8, 1, 1, 0], "h"],
  ["DISAPPEARED", [8, 0, 2, 0], null],
  ["REVERSED", [6, 0, 2, 2], "a"],
  ["EMERGED", [4, 0, 2, 2], "a"],
] as const)("matched direction: %s", (change, counts, beneficiary) => {
  const [pressure, , , explosive] = compare([...counts]);
  expect(pressure).toMatchObject({ change, beneficiary, support: 4 });
  expect(explosive.beneficiary).toBe(
    beneficiary ? (beneficiary === "h" ? "a" : "h") : null,
  );
  if (change === "REVERSED") {
    expect(pressure.raw?.values).toEqual([0.6, 0.6, 0.4, 0.4]);
    expect(pressure.matched?.values).toEqual([0.375, 0.375, 0.625, 0.625]);
  }
});
it.each(["down", "distance", "score"])("requires common %s", (key) => {
  const [p] = compare([8, 2, 0, 0], (p, i) => {
    if (i === 3) {
      if (key === "score") p.before = [0, 0];
      else if (key === "distance") p.distance = 6;
      else p.down = 4;
    }
  });
  expect(p).toMatchObject({
    support: 0,
    matched: null,
    beneficiary: null,
    change: "INSUFFICIENT",
  });
});
it("withholds unknown situations and missing unit-specific opportunities", () => {
  for (const field of ["rushOpportunity", "blockOpportunity"] as const) {
    const [p, , , x] = compare([8, 2, 0, 0], (p) => {
      p[field] = null;
    });
    expect(p.matched).toBeNull();
    expect(x.beneficiary).toBe("a");
  }
  const [u] = compare([8, 2, 0, 0], (p) => {
    if (p.id === "0") p.down = null;
  });
  expect(u.reason).toBe("Unknown eligible context");
  expect(u.beneficiary).toBeNull();
});
