import { describe, expect, it } from "vitest";
import { commercialScenario } from "../../icvs/mmos/commercial";
import { financeScenario } from "../../icvs/mmos/finance";
import { exercise } from "../../icvs/mmos/mission";

describe("WP013-R • independent operating rehearsal", () => {
  it("covers all sixteen distinct departments and labels the brief as synthetic", () => {
    const { departments, summary } = exercise();
    expect(departments).toHaveLength(16);
    expect(new Set(departments.map((name) => name.trim())).size).toBe(16);
    expect(departments.every((name) => name.trim().length > 0)).toBe(true);
    expect(summary).toMatch(/synthetic/i);
  });

  it("carries unresolved departmental evidence forward and holds daily close", () => {
    const commercial = commercialScenario();
    const brief = exercise(commercial);
    const finance = financeScenario(commercial.order);
    expect(finance.exceptions.length).toBeGreaterThan(0);
    expect(brief.exceptions).toEqual(
      expect.arrayContaining([...finance.exceptions, ...commercial.exceptions]),
    );
    expect(brief.closed).toBe(false);
  });

  it("discards local display edits when generating the next independent report", () => {
    const previous = exercise();
    const outstanding = [...previous.exceptions];
    previous.exceptions.length = 0;
    previous.departments.pop();
    const rebuilt = exercise();
    expect(rebuilt.exceptions).toEqual(outstanding);
    expect(rebuilt.departments).toHaveLength(16);
    expect(rebuilt.closed).toBe(false);
  });

  it("rejects handoff snapshots inconsistent with the provider amount or currency", () => {
    const sale = commercialScenario();
    expect(Object.isFrozen(sale.order)).toBe(true);
    for (const drift of [{ priceMinor: 1201 }, { currency: "GBP" }]) {
      const order = Object.freeze({ ...sale.order, ...drift });
      expect(() => exercise({ ...sale, order })).toThrow();
    }
    expect(exercise(sale).summary).toContain(sale.order.orderId);
  });

  it("samples 100 synthetic operating briefs with stable unresolved balances", async () => {
    // Yield to the event loop for Workers clocks; timing includes that yield.
    const start = performance.now();
    const briefs = Array.from({ length: 100 }, () => exercise());
    await new Promise((resolve) => setTimeout(resolve, 0));
    const elapsed = performance.now() - start;
    console.info("WP013: 100 synthetic briefs including one timer yield, ms:", elapsed);
    for (const brief of briefs) {
      expect(brief.closed).toBe(false);
      expect(brief.exceptions).toContain("Missing settlement evidence");
      expect(brief.summary).toBe(briefs[0].summary);
    }
  });
});
