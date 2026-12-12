import type { Project, ProjectStep } from "../api/projects";

/** Present the recorded state without guessing whether an executor call ran. */
export function projectStepStatus(step: ProjectStep): { label: string; guidance?: string } {
  if (!step.failureCode) return { label: step.status };
  if (step.failureCode === "EXECUTOR_UNAVAILABLE") return {
    label: step.status === "pending" ? "Waiting for recovery" : "Needs attention",
    guidance: step.resultId
      ? "A project result is linked. Check it and the executor logs before another attempt."
      : "No project result is linked. The cause is not yet known; check the executor record before another attempt.",
  };
  if (step.failureCode === "EXECUTOR_NOT_CONFIGURED") return {
    label: "Needs attention", guidance: "The project executor is not configured. Configure it before trying again.",
  };
  if (step.failureCode === "EXECUTOR_PENDING") return {
    label: "Waiting for executor response", guidance: "The executor has not returned a completed result yet.",
  };
  if (step.failureCode === "SOURCE_NOT_CONFIGURED") return {
    label: "Needs attention", guidance: "The research source is not configured. Configure it before continuing.",
  };
  if (step.failureCode === "REVIEW_REJECTED") return {
    label: "Rejected", guidance: "The reviewed result was rejected. Create a new project for another attempt.",
  };
  if (step.failureCode === "PROJECT_CANCELLED") return { label: "Cancelled" };
  return { label: "Needs attention", guidance: "Check the project events and logs before taking the next step." };
}

export function projectStatus(project: Pick<Project, "status" | "steps">): string {
  if (project.status === "running" && project.steps.some(step => step.status === "pending" && step.failureCode === "EXECUTOR_UNAVAILABLE")) {
    return "Waiting for recovery";
  }
  return project.status;
}
