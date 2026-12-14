import { expect, it } from "vitest";
import { provenanceList, provenanceSummary, runtimeList, runtimeSummary } from "../runtime-readiness";

const unit = { id: "unit", name: "Unit", state: "RUNNING", updatedAt: 12 };
const event = {
  id: "ref",
  type: "view",
  entityId: "one",
  timestamp: 12,
  source: "source",
  version: "1",
  dependencies: [],
  payload: "private",
};
it("keeps administrative state, malformed rows and duplicates out of live runtime status", () => {
  for (const data of [
    null,
    {},
    [unit, unit],
    [{ ...unit, state: "active" }],
    [{ ...unit, updatedAt: -1 }],
    [{ ...unit, id: " " }],
  ])
    expect(() => runtimeList(data)).toThrow();
  expect(runtimeList([unit])).toEqual([unit]);
  expect(runtimeList([])).toEqual([]);
});
it("requires ordered unique dependencies and predecessor links without displaying event contents", () => {
  const next = { ...event, id: "next", dependencies: ["ref"] };
  for (const data of [
    [next, event],
    [event, event],
    [event, { ...next, dependencies: [] }],
    [event, { ...next, dependencies: ["ref", "ref"] }],
    [{ ...event, source: null }],
  ])
    expect(() => provenanceList(data)).toThrow();
  expect(provenanceList([event, next])).toEqual(["ref", "next"].map((id) => ({ id, type: "view", entityId: "one" })));
});

it("distinguishes created, stopped and failed units from live execution", () => {
  const units = runtimeList(["CREATED", "STOPPED", "FAILED", "RUNNING"].map(state => ({ ...unit, id: state, state })));
  expect(runtimeSummary(units)).toMatch(/1 of 4 running.*unverified.*2 stopped or failed/);
  expect(runtimeSummary(units)).toContain("1 created but not started");
  expect(runtimeSummary(units)).toContain("1 stopped, 1 failed");
  expect(runtimeSummary(runtimeList([{ ...unit, state: "FAILED" }]))).not.toContain("Restored");
  expect(runtimeSummary(runtimeList([unit]))).not.toContain("resuming");
});

it("counts only same-entity predecessors across interleaved sources and versions", () => {
  const other = { ...event, id: "other", entityId: "two", dependencies: ["ref"] };
  const next = { ...event, id: "next", source: "new", version: "2", dependencies: ["other"] };
  expect(() => provenanceList([event, other, next])).toThrow(/previous event for this entity/);
  const history = provenanceList([event, other, { ...next, dependencies: ["other", "ref"] }]);
  const summary = provenanceSummary(history);
  expect(summary).toContain("Events: 3. Entities: 2.");
  expect(summary).toContain("predecessor links checked: 1");
  expect(summary).toContain("Replay and durability are unverified");
  expect(summary).not.toContain("private");
  expect(provenanceSummary(provenanceList([event, other]))).toContain("No same-entity predecessor");
  expect(provenanceSummary([])).toContain("Events: 0");
});
