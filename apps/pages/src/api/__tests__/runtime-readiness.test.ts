import { expect, it } from "vitest";
import { provenanceList, runtimeList, runtimeSummary } from "../runtime-readiness";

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
  expect(runtimeSummary(runtimeList([unit]))).not.toContain("resuming");
});
