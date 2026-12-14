import { useCallback, useEffect, useState } from "react";
import type { Project } from "../api/projects";
import { api, type ApiError } from "../api/client";
import { useApi } from "../hooks/useApi";
import { useGovernor } from "../layouts/GovernorLayout";
import { projectLifetimeMs } from "../routes/workspace-context";
import { capabilityTargets } from "../../../../icvs/project-plan";
import { inProjectScope, projectObjective, type Registration } from "./project-status";

export function ProjectObjective({
  project,
  selected,
  actor,
  observedAt,
}: {
  project: Project;
  selected: string;
  actor: string;
  observedAt?: number;
}) {
  const { role, actorId } = useGovernor();
  const [expired, setExpired] = useState<number>();
  useEffect(() => {
    if (!observedAt) return;
    const timer = window.setTimeout(
      () => setExpired(observedAt),
      Math.max(0, observedAt + projectLifetimeMs - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [observedAt]);
  if (
    role !== "Governor" ||
    actorId !== actor ||
    !observedAt ||
    expired === observedAt ||
    observedAt > Date.now() ||
    Date.now() - observedAt >= projectLifetimeMs ||
    !inProjectScope(project, selected, actor)
  )
    return null;
  return <Assessment key={`${actor}:${selected}`} project={project} />;
}

function Assessment({ project }: { project: Project }) {
  // Only declared IDs, independent of the registry list's pagination. No creation or activation fallback.
  const ids = Object.values(capabilityTargets)
    .filter((id) => project.steps.some((s) => s.icvId === id && ["pending", "running"].includes(s.status)))
    .join(",");
  const load = useCallback(
    async (signal: AbortSignal) =>
      Promise.all(
        ids
          ? ids.split(",").map(async (id) => {
              try {
                const record = await api<Registration>(`/api/registry/icvs/${id}`, { signal });
                if (record?.id !== id) throw new Error("Unexpected registry identity");
                return record;
              } catch (error) {
                if ((error as ApiError).status === 404) return null;
                throw error;
              }
            })
          : [],
      ),
    [ids],
  );
  const registry = useApi(load, 10000);
  const records =
    !registry.error && registry.updatedAt && Date.now() - registry.updatedAt < projectLifetimeMs
      ? registry.data?.filter((r) => r !== null)
      : undefined;
  const plan = projectObjective(project, project.id, project.actor, records);
  if (!plan) return null;
  return (
    <details>
      <summary>
        BE-MAX proposal · {plan.done}/{plan.total} steps complete{plan.blocked ? " · Blocked" : ""}
      </summary>
      <p>{plan.objective}</p>
      <p>{plan.reason}</p>
      {plan.gaps.map((gap) => (
        <p key={gap}>{gap}</p>
      ))}
      {"focus" in plan && plan.focus && (
        <>
          {plan.priority && <p>{plan.priority}</p>}
          <p>
            {plan.focus.name} · {plan.focus.capability} · {plan.focus.icvId} · Assignment {plan.focus.assignmentId} · Workflow{" "}
            {plan.focus.workflowId}
          </p>
          {plan.inputs.map((input) => (
            <p key={input.id}>
              Input from {input.icvId}: {input.resultId}
            </p>
          ))}
        </>
      )}
      {plan.lineage.map((item) => (
        <p key={item.step}>
          {item.step}: result {item.result} · review {item.review} · event {item.event}
        </p>
      ))}
      {plan.signal && (
        <p>
          Project event: {plan.signal.eventType} · {plan.signal.id} · {plan.signal.createdAt}
        </p>
      )}
      <p>
        Read only. No work started or budget committed by this proposal. Stop at the next review or loss of authority.
      </p>
    </details>
  );
}
