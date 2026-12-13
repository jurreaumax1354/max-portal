import { useEffect, useState } from "react";
import type { Project } from "../api/projects";
import { projectLifetimeMs } from "../routes/workspace-context";
import { projectObjective } from "./project-status";

export function ProjectObjective({ project, selected, actor, observedAt }: {
  project: Project; selected: string; actor: string; observedAt?: number;
}) {
  const [expired, setExpired] = useState<number>();
  useEffect(() => {
    if (!observedAt) return;
    const timer = window.setTimeout(() => setExpired(observedAt), Math.max(0, observedAt + projectLifetimeMs - Date.now()));
    return () => window.clearTimeout(timer);
  }, [observedAt]);
  if (!observedAt || expired === observedAt || observedAt > Date.now() || Date.now() - observedAt >= projectLifetimeMs) return null;
  const plan = projectObjective(project, selected, actor);
  if (!plan) return null;
  return <details>
    <summary>BE-MAX proposal · {plan.done}/{plan.total} steps complete</summary>
    <p>{plan.objective}</p>
    {"focus" in plan && plan.focus && <>
      <p>{plan.focus.capability} · {plan.focus.icvId} · Assignment {plan.focus.assignmentId}</p>
      {plan.inputs.map(input => <p key={input.id}>Input from {input.icvId}: {input.resultId}</p>)}
    </>}
    <p>Project event: {plan.signal.eventType} · {plan.signal.id}</p>
    <p>Read only. No work started or budget committed by this proposal. Stop at the next review or loss of authority.</p>
  </details>;
}
