import { expect, it } from "vitest";
import { SimulationEngine } from "../../max-core/simulation/engine";

// New synthetic contract probes only. Neither historical models nor approved rules.
function probe(
  id: string,
  initial: number[],
  update: (state: readonly number[]) => number[],
) {
  const engine = new SimulationEngine<number[]>({
    id: "probe:" + id,
    version: "0.1",
    dependencies: [],
    confidence: 0,
    initial,
    step: update,
  });
  const states = Array.from({ length: 4 }, () => engine.advance({}));
  expect(engine.verifyReplay().valid).toBe(true);
  return states;
}

it("preserves position units for constant acceleration over one-second ticks", () => {
  const path = probe("mechanics", [0, 2], ([x, v]) => [x + v + 1, v + 2]);
  path.forEach(([x, v], i) => {
    const t = i + 1;
    expect([x, v]).toEqual([2 * t + t * t, 2 + 2 * t]);
  });
});

it.each([0, 0.25, 0.5, 1])(
  "classically evolves diagonal state under bit flip noise %s",
  (p) => {
    // Diagonal only: no phase, entanglement, device or hardware noise claims.
    const path = probe("diagonal-" + p, [1, 0], ([a, b]) => [
      (1 - p) * a + p * b,
      p * a + (1 - p) * b,
    ]);
    path.forEach(([a, b], i) => {
      expect(a + b).toBeCloseTo(1, 12);
      expect(a - b).toBeCloseTo((1 - 2 * p) ** (i + 1), 12);
      expect(Math.min(a, b)).toBeGreaterThanOrEqual(0);
    });
  },
);

it("preserves mass in a closed two-reservoir exchange", () => {
  const path = probe("reservoirs", [100, 0], ([a, b]) => [
    a - (a - b) / 4,
    b + (a - b) / 4,
  ]);
  path.forEach(([a, b], i) => {
    expect(a + b).toBe(100);
    expect(a - b).toBe(100 / 2 ** (i + 1));
  });
});

it("conserves a finite synthetic cohort under adoption with no exit", () => {
  const path = probe("cohort", [16, 0], ([eligible, joined]) => [
    eligible / 2,
    joined + eligible / 2,
  ]);
  expect(path).toEqual([
    [8, 8],
    [4, 12],
    [2, 14],
    [1, 15],
  ]);
});
