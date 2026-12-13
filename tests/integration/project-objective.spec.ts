import { expect, it } from "vitest";
import type { Project } from "../../apps/pages/src/api/projects";
import { projectObjective } from "../../apps/pages/src/components/project-status";

const project: Project = {
  id: "north", actor: "owner", name: "Scoped work", module: "max-media", correlationId: "trace",
  status: "running", factoryHandoff: null, dependencies: [{ stepKey: "interpret", dependsOn: "observe" }],
  events: [{ eventType: "review_recorded", id: "proof", correlationId: "trace", actor: "owner", stepId: "observe", createdAt: "2026-01-01" }],
  steps: ["interpret", "observe"].map((id, index) => ({
    id, stepKey: id, name: id, capability: id, icvId: `${id}-icv`, workflowId: `w-${id}`, assignmentId: `a-${id}`,
    status: index ? "completed" : "pending", resultId: index ? "source" : null, failureCode: null,
    attempts: index, summary: null, payload: null,
  })),
};

it("traces the next capability to its recorded inputs without changing project state", () => {
  const snapshot = JSON.stringify(project);
  const plan = projectObjective(project, "north", "owner");
  expect(plan).toMatchObject({ done: 1, total: 2, focus: { icvId: "interpret-icv" }, inputs: [{ resultId: "source" }] });
  expect(projectObjective(project, "north", "owner")).toEqual(plan);
  expect(JSON.stringify(project)).toBe(snapshot);
});

it("withholds proposals across project, actor, correlation and cancellation boundaries", () => {
  expect(projectObjective(project, "south", "owner")).toBeNull();
  expect(projectObjective(project, "north", "other")).toBeNull();
  expect(projectObjective({ ...project, correlationId: "different" }, "north", "owner")).toBeNull();
  expect(projectObjective({ ...project, status: "cancelled" }, "north", "owner")).toBeNull();
});

it("stops at broken lineage or unresolved execution instead of suggesting a retry", () => {
  for (const steps of [project.steps.map(step => ({ ...step, resultId: null })),
    project.steps.map(step => ({ ...step, failureCode: "RECONCILIATION_REQUIRED" }))]) {
    expect(projectObjective({ ...project, steps }, "north", "owner")?.objective).toMatch(/^Reconcile/);
  }
});
