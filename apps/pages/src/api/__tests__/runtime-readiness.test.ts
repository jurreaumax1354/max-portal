import { expect, it } from "vitest";
import { hostFailure, hostPreflight, scopedHistory, type RunEvidence, provenanceList, provenanceSummary, runtimeList, runtimeSummary } from "../runtime-readiness";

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

const settled = { loading: false, refreshing: false };
const runtime = { ...settled, data: runtimeList([unit]) };
const history = { ...settled, data: scopedHistory([{ ...event, source: unit.id }]) };
const digest = "a".repeat(64);
const run: RunEvidence = {
  ownerId: "owner", projectId: event.entityId, icvId: unit.id, eventIds: [event.id],
  execution: "completed", checkpoint: "durable", receipt: digest, replayReceipt: digest,
  expiresAt: Date.now() + 600000, isCurrent: () => true,
};

it("keeps unconfigured, unknown outages and configured outages separate", () => {
  expect(hostFailure(503, "UNCONFIGURED")).toBe("unconfigured");
  expect(hostFailure(503)).toBe("unavailable");
  expect(hostPreflight({ ...settled, data: "unconfigured" }, history, "owner")).toContain("not configured");
  expect(hostPreflight({ ...settled, data: "unavailable" }, history, "owner")).toContain("unknown");
  expect(hostPreflight({ ...settled, data: "unavailable" }, history, "owner", run)).toContain("Configured host unavailable");
});

it.each([[401, "Authentication rejected"], [403, "Authorization rejected"], [404, "outside your scope"]] as const)(
  "prioritizes %i over retained data without disclosing the response", (status, expected) => {
    const error = hostFailure(status, "private");
    for (const result of [hostPreflight({ ...runtime, error }, history, "owner", run),
      hostPreflight(runtime, { ...history, error }, "owner", run)]) {
      expect(result).toContain(expected);
      expect(result).not.toContain("private");
    }
  });

it("does not infer execution or durable recovery from health, returned flags or filtered history", () => {
  const forged = runtimeList([{ ...unit, ...run, witnessReceipt: digest }]);
  expect(hostPreflight({ ...settled, data: forged }, history, "owner")).toContain("execution unverified");
  expect(hostPreflight(runtime, history, "owner", { ...run, execution: "unavailable" })).toContain("execution unavailable");
  expect(hostPreflight({ ...settled, data: [{ ...unit, state: "STOPPED" }] }, history, "owner", run)).toContain("execution unavailable");
  for (const data of ["unavailable", "unconfigured", []] as const)
    expect(hostPreflight(runtime, { ...settled, data: typeof data === "string" ? data : [] }, "owner", run)).toContain("Provenance unavailable");
  expect(hostPreflight(runtime, { ...history, error: "private" }, "owner", run)).toContain("Provenance unavailable");
  for (const change of [{ eventIds: ["missing", event.id] }, { projectId: "foreign" }])
    expect(hostPreflight(runtime, history, "owner", { ...run, ...change })).toContain("Provenance incomplete");
  expect(hostPreflight(runtime, { ...settled, data: scopedHistory([event]) }, "owner", run)).toContain("Provenance incomplete");
});

it("requires current scoped evidence and independent receipt agreement at every stage", () => {
  const check = (change: Partial<RunEvidence>) => hostPreflight(runtime, history, "owner", { ...run, ...change });
  expect(check({ checkpoint: "unavailable" })).toContain("storage unavailable");
  for (const change of [{ replayReceipt: undefined }, { receipt: "short" }, { witnessReceipt: "b".repeat(64) }])
    expect(check(change)).toContain("verification incomplete");
  expect(check({})).toContain("witness outstanding");
  const witnessed = { ...run, witnessReceipt: digest };
  expect(check(witnessed)).toContain("fully verified");
  expect(check({ ...witnessed, isCurrent: () => { throw new Error("private"); } })).toContain("execution unverified");
  for (const change of [{ expiresAt: 0 }, { ownerId: "other" }, { icvId: "foreign" }, { isCurrent: () => false }])
    expect(check({ ...witnessed, ...change })).toContain("execution unverified");
  expect(hostPreflight({ ...runtime, refreshing: true }, history, "owner", witnessed)).toContain("Checking");
});
