import { describe, expect, it } from "vitest";
import { projectStatus, projectStepStatus } from "../../components/project-status";
import type { ProjectStep } from "../projects";

const step = (status: string, failureCode: string | null): ProjectStep => ({
  id: "step", stepKey: "discovery", name: "Discovery", capability: "analysis", icvId: "analysis-icv",
  workflowId: "workflow", assignmentId: "assignment", status, attempts: 1, failureCode, resultId: null,
  summary: null, payload: null,
});

describe("project recovery status", () => {
  it("does not claim an executor was offline or automatic recovery is running", () => {
    const pending = step("pending", "EXECUTOR_UNAVAILABLE");
    expect(projectStatus({ status: "running", steps: [pending] })).toBe("Waiting for recovery");
    expect(projectStepStatus(pending)).toEqual({
      label: "Waiting for recovery",
      guidance: "No project result is linked. The cause is not yet known; check the executor record before another attempt.",
    });
    expect(projectStepStatus({ ...pending, resultId: "saved" }).guidance).toContain("A project result is linked");
    expect(projectStepStatus(step("failed", "EXECUTOR_UNAVAILABLE")).label).toBe("Needs attention");
  });
  it("preserves normal states and gives a safe message for an unknown failure", () => {
    expect(projectStatus({ status: "running", steps: [step("pending", null)] })).toBe("running");
    expect(projectStepStatus(step("review", null)).label).toBe("review");
    expect(JSON.stringify(projectStepStatus(step("failed", "SOME_FUTURE_INTERNAL_CODE")))).not.toContain("SOME_FUTURE_INTERNAL_CODE");
  });
});
