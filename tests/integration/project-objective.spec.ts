import { expect, it } from "vitest";
import type { Project } from "../../apps/pages/src/api/projects";
import { projectObjective } from "../../apps/pages/src/components/project-status";

const registry = [{ id: "analysis-icv", role: "analysis", status: "active" }];
const now = Date.parse("2026-01-01T00:01:00Z");
function fixture(): Project {
  const identity = { assignmentId: "a-observe", workflowId: "w-observe", icvId: "research-icv", attempt: 1 };
  const event = (eventType: string, details: Record<string, unknown>, stepId: string | null = "observe") => ({
    eventType,
    id: eventType,
    details,
    stepId,
    actor: "owner",
    correlationId: "trace",
    createdAt: "2026-01-01T00:00:00Z",
  });
  return {
    id: "north",
    actor: "owner",
    name: "Scoped work",
    module: "max-media",
    correlationId: "trace",
    status: "running",
    factoryHandoff: null,
    dependencies: [{ stepKey: "interpret", dependsOn: "observe" }],
    events: [
      event("project_running", {}, null),
      event("step_started", identity),
      event("inputs_bound", { ...identity, claim: 1, parents: [] }),
      event("result_stored", { resultId: "source" }),
      event("review_recorded", { reviewId: "proof", decision: "approved", reason: "checked" }),
    ],
    steps: ["interpret", "observe"].map((id, i) => ({
      id,
      stepKey: id,
      name: id,
      capability: i ? "research" : "analysis",
      icvId: i ? "research-icv" : "analysis-icv",
      workflowId: `w-${id}`,
      assignmentId: `a-${id}`,
      status: i ? "completed" : "pending",
      resultId: i ? "source" : null,
      failureCode: null,
      attempts: i,
      summary: i ? "recorded" : null,
      payload: i ? {} : null,
    })),
  };
}
const assess = (project: Project) => projectObjective(project, "north", "owner", registry, now);
it("traces the next capability to a reviewed source without changing project state or granting powers", () => {
  const project = fixture();
  const snapshot = JSON.stringify(project);
  const plan = assess(project);
  expect(plan).toMatchObject({
    blocked: false,
    done: 1,
    total: 2,
    focus: { icvId: "analysis-icv" },
    inputs: [{ resultId: "source" }],
    lineage: [{ review: "proof", event: "review_recorded" }],
  });
  expect(assess(project)).toEqual(plan);
  expect(JSON.stringify(project)).toBe(snapshot);
  expect(Object.values(plan!)).not.toContainEqual(expect.any(Function));
});
it("withholds proposals for unrelated identity, correlation and cancellation", () => {
  const p = fixture();
  expect(projectObjective(p, "south", "owner")).toBeNull();
  expect(projectObjective(p, "north", "other")).toBeNull();
  expect(assess({ ...p, correlationId: "other" })).toBeNull();
  expect(assess({ ...p, status: "cancelled" })).toBeNull();
});
it.each(
  [
    undefined,
    [],
    [...registry, ...registry],
    [{ ...registry[0], role: "writing" }],
    [{ ...registry[0], status: "suspended" }],
  ].map((rows) => ({ rows })),
)("requires one active matching registration: %j", ({ rows }) => {
  const result = projectObjective(fixture(), "north", "owner", rows, now);
  expect(result?.blocked).toBe(true);
  expect(result?.gaps).toHaveLength(1);
});
const failures: [string, (p: Project) => void, RegExp][] = [
  ["missing objective", (p) => (p.name = " "), /supply/],
  ["placeholder", (p) => (p.name = "TBD"), /clarify/],
  ["ambiguous steps", (p) => (p.steps[0].name = "Observe"), /clarify/],
  ["missing prerequisite", (p) => (p.dependencies[0].dependsOn = "absent"), /prerequisites/],
  ["cycle", (p) => p.dependencies.push({ stepKey: "observe", dependsOn: "interpret" }), /cyclic/],
  ["wrong ICV", (p) => (p.steps[0].icvId = "writer-icv"), /Capability gap/],
  ["unknown role", (p) => (p.steps[0].capability = "other"), /unsupported/],
  ["duplicate assignment", (p) => (p.steps[0].assignmentId = "a-observe"), /duplicate/],
  ["blank review rationale", (p) => (p.events[4].details!.reason = " "), /approval/],
  ["backdated approval", (p) => (p.events[4].createdAt = "2025-12-31T23:59:59Z"), /approval/],
  ["expired receipt", (p) => {
    p.events[1].createdAt = p.events[2].createdAt = "2025-12-31T23:58:00Z";
  }, /receipt/],
  ["missing proof", (p) => p.events.pop(), /approval/],
  ["wrong result", (p) => (p.steps[1].resultId = "other"), /receipt/],
  ["missing binding", (p) => p.events.splice(2, 1), /binding/],
  ["conflicting approval", (p) => (p.events[4].details!.decision = "rejected"), /approval/],
  ["earlier claim after attempt reset", (p) => p.events.splice(1, 0, { ...p.events[1], id: "earlier" }), /binding/],
  ["duplicate dispatch", (p) => p.events.splice(2, 0, { ...p.events[2], id: "repeat" }), /binding/],
  ["missing events", (p) => (p.events = []), /missing/],
  ["invalid calendar date", (p) => (p.events[4].createdAt = "2025-02-30T00:00:00Z"), /future/],
  ["future event", (p) => (p.events[4].createdAt = "2099-01-01"), /future/],
  ["wrong state", (p) => (p.status = "completed"), /status/],
  ["interruption", (p) => (p.steps[0].failureCode = "EXECUTOR_UNAVAILABLE"), /executor record/],
  ["pending receipt", (p) => (p.steps[0].resultId = "unexpected"), /contradictory/],
  [
    "stale execution",
    (p) => {
      p.steps[1].status = "running";
      p.events[1].createdAt = "2025-12-31T20:00:00Z";
    },
    /Stale/,
  ],
];
it.each(failures)("blocks %s", (_, change, reason) => {
  const p = fixture();
  change(p);
  const result = assess(p);
  expect(result).toMatchObject({ blocked: true, reason: expect.stringMatching(reason) });
  expect(result).not.toHaveProperty("focus");
});
it("monitors only a current claim with an exact approved handoff", () => {
  const p = fixture();
  const s = p.steps[0];
  s.status = "running";
  s.attempts = 1;
  const claim = { assignmentId: s.assignmentId, workflowId: s.workflowId, icvId: s.icvId, attempt: 1 };
  const parent = { ...p.events[1].details, stepId: "observe", resultId: "source", reviewId: "proof" };
  p.events.push(
    { ...p.events[1], stepId: s.id, id: "second", details: claim },
    { ...p.events[2], stepId: s.id, id: "bound", details: { ...claim, claim: 1, parents: [parent] } },
  );
  expect(assess(p)).toMatchObject({ blocked: false, objective: expect.stringMatching(/Monitor the active/) });
  expect(projectObjective(p, "north", "owner", registry, now + 60000)?.reason).toMatch(/Stale/);
  p.events[4].createdAt = "2026-01-01T00:00:01Z";
  expect(assess(p)?.reason).toMatch(/Handoff/);
  p.events[4].createdAt = p.events[1].createdAt;
  parent.reviewId = "unrelated";
  expect(assess(p)?.reason).toMatch(/Handoff/);
});
it("escalates paused work and withholds authority after an actor change", () => {
  const p = fixture();
  p.status = "paused";
  p.events.push({ ...p.events[0], eventType: "project_paused", id: "stop" });
  expect(assess(p)).toMatchObject({ blocked: true, reason: expect.stringMatching(/confirm authority/) });
  p.events[0].actor = "other";
  expect(assess(p)).toBeNull();
});

it("requires a fresh binding after an attempt reset, even when the ICV and attempt match", () => {
  const p = fixture();
  const binding = p.events[2];
  p.events.splice(2, 0, { ...p.events[1], id: "after-reset" });
  expect(assess(p)).toMatchObject({ blocked: true, done: 0 });
  binding.details!.claim = 2;
  expect(assess(p)).toMatchObject({ blocked: false, done: 1 });
  p.events.splice(3, 1);
  expect(assess(p)).toMatchObject({ blocked: true, done: 0 });
});

it("withholds completion when final acceptance is missing or predates the step decision", () => {
  const p = fixture();
  p.steps.shift();
  p.dependencies = [];
  p.status = "completed";
  const state = { ...p.events[0], id: "finish", eventType: "project_completed" };
  p.events.push(state);
  expect(assess(p)?.blocked).toBe(true);
  const final = { ...p.events[4], id: "final", stepId: null, details: { ...p.events[4].details, reviewId: "last" } };
  p.events.push(final);
  expect(assess(p)?.blocked).toBe(false);
  final.createdAt = "2025-12-31T23:59:59Z";
  expect(assess(p)?.blocked).toBe(true);
  state.createdAt = final.createdAt;
  expect(assess(p)?.blocked).toBe(true);
});

it("prioritizes the longest eligible handoff chain without dispatching or reordering the project", () => {
  const p = fixture();
  const step = (id: string) => ({ ...p.steps[0]!, id, name: id, stepKey: id, workflowId: `w-${id}`, assignmentId: `a-${id}` });
  p.steps.unshift(step("independent"));
  p.steps.push(step("audit"), step("compare"));
  p.dependencies.push({stepKey: "audit", dependsOn: "interpret"}, {stepKey: "compare", dependsOn: "audit"});
  const before = structuredClone(p);
  expect(assess(p)).toMatchObject({focus: {stepKey: "interpret"}, priority: expect.stringContaining("2 further steps")});
  expect(p).toEqual(before);
  p.dependencies.push({stepKey: "interpret", dependsOn: "compare"});
  expect(assess(p)).toMatchObject({blocked: true});
  expect(assess(p)).not.toHaveProperty("priority");
});
