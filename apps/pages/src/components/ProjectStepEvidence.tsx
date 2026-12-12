import type { ProjectStep } from "../api/projects";

/** References returned by the actor-scoped project read, never an executor receipt. */
export function ProjectStepEvidence({ step, correlationId }: { step: ProjectStep; correlationId?: string }) {
  if (!step.failureCode && !step.resultId) return null;
  return <details>
    <summary>Step evidence</summary>
    <p>Step: {step.id}</p>
    {correlationId && <p>Project correlation: {correlationId}</p>}
    {step.workflowId && <p>Workflow: {step.workflowId}</p>}
    {step.assignmentId && <p>Assignment: {step.assignmentId}</p>}
    {step.resultId && <p>Stored result: {step.resultId}</p>}
  </details>;
}
