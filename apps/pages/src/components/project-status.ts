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

/** Advisory only. The worker remains authoritative for all handoffs and actions. */
export function projectObjective(project: Project, selected: string, actor: string) {
  if (!actor || project.actor !== actor || !selected || project.id !== selected || !project.correlationId ||
      !["queued", "running", "paused", "failed", "review", "completed"].includes(project.status)) return null;
  const steps = new Map(project.steps.map(step => [step.stepKey, step]));
  if (!steps.size || steps.size !== project.steps.length || project.dependencies.some(edge =>
    !steps.has(edge.stepKey) || !steps.has(edge.dependsOn))) return null;
  const completed = project.steps.filter(step => step.status === "completed");
  const signal = project.events.slice().reverse().find(event =>
    event.actor === actor && event.correlationId === project.correlationId);
  if (!signal) return null;
  const progress = { signal, done: completed.length, total: steps.size };
  const stop = { ...progress, objective: "Reconcile the project evidence before any further action." };
  if (completed.some(step => !step.resultId) || project.status === "failed" || project.status === "paused" ||
      project.steps.some(step => step.failureCode || step.status === "failed")) return stop;
  if (project.status === "completed" || project.status === "review") {
    if (completed.length !== steps.size) return stop;
    return { ...progress, objective: project.status === "completed"
      ? "Report the approved outcome. Release requires separate authority."
      : "Compare the completed results with the objective before final review." };
  }
  const focus = project.steps.find(step => step.status === "review") ??
    project.steps.find(step => step.status === "running") ??
    project.steps.find(step => step.status === "pending" && project.dependencies.every(edge =>
      edge.stepKey !== step.stepKey || steps.get(edge.dependsOn)?.status === "completed"));
  if (!focus || !focus.icvId || !focus.capability || !focus.assignmentId || !focus.workflowId ||
      (focus.status === "review" && !focus.resultId)) return stop;
  const inputs = project.dependencies.filter(edge => edge.stepKey === focus.stepKey).map(edge => steps.get(edge.dependsOn)!);
  if (inputs.some(step => step.status !== "completed")) return stop;
  const objective = focus.status === "review" ? "Check this result against its inputs before deciding."
    : focus.status === "running" ? "Monitor the active assignment for a result. Do not duplicate it."
    : project.status === "queued" ? "Check the first assignment and budget before deciding whether to start."
    : "Monitor the next handoff. Check the project events if progress stops.";
  return { ...progress, objective, focus, inputs };
}
