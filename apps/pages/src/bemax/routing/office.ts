import type { Project, ProjectStep } from "../../api/projects";
import { getProject, listProjects } from "../../api/projects";
import { validProjectRef } from "../../../../../icvs/project-plan";

export function officeIntent(input: string) {
  const text = input
    .trim()
    .toLowerCase()
    .replace(/^bee?-?max[,:]?\s+/, "")
    .replace(/[.!?]+$/, "")
    .replace(/\s+/g, " ");
  if (
    /^(?:please )?(?:investigate|assess|review|what is) (?:the )?(?:current )?(?:max[- ])?sports(?: desk)? commercial readiness$/.test(
      text,
    )
  )
    return input.trim().endsWith("?") || text.startsWith("what")
      ? "assessment"
      : "investigate";
  if (/^(?:the |open |show me (?:the )?)?sports desk$/.test(text))
    return "sports";
  if (/^(?:who is|who's) working on (?:max[- ])?sports$/.test(text))
    return "sports";
  if (
    /^(?:what are the icvs doing|show (?:me )?(?:active work|icv activity))$/.test(
      text,
    )
  )
    return "activity";
  if (/^what (?:is blocked|needs attention)$/.test(text)) return "blocked";
  if (/^what (?:requires|needs) my approval$/.test(text)) return "decisions";
  if (text === "what happened yesterday") return "yesterday";
  if (
    /^(?:show (?:me )?(?:the )?evidence|that project|show (?:me )?that project)$/.test(
      text,
    )
  )
    return "evidence";
  if (
    /^(?:stop|cancel) (?:that|the|this) (?:operation|assignment|project)$/.test(
      text,
    )
  )
    return "stop";
  if (
    /^continue(?: (?:the )?(?:previous assignment|that project|this project))?$/.test(
      text,
    )
  )
    return "continue";
  if (/^(?:i approve|approved?|i authorize|confirm|i confirm)\b/.test(text))
    return "approval";
  if (
    /^(?:(?:please|go ahead and) )?(?:deploy|publish|pay|transfer funds|enable payments|activate payments|bypass|override governor)\b/.test(
      text,
    )
  )
    return "restricted";
  return null;
}
export type OfficeIntent = NonNullable<ReturnType<typeof officeIntent>>;

export function stepState(step: ProjectStep) {
  if (step.status === "failed") return "FAILED";
  if (step.failureCode === "EXECUTOR_PENDING") return "WAITING";
  if (step.failureCode)
    return step.failureCode === "PROJECT_CANCELLED" ? step.status : "BLOCKED";
  if (step.status === "review") return "APPROVAL_REQUIRED";
  const state = step.status.toUpperCase();
  return [
    "AVAILABLE",
    "ASSIGNED",
    "RUNNING",
    "WAITING",
    "BLOCKED",
    "COMPLETED",
    "STOPPED",
    "APPROVAL_REQUIRED",
  ].includes(state)
    ? state
    : step.status;
}

export function yesterday(when: string, now = new Date()) {
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const at = Date.parse(when);
  return at >= today - 86400000 && at < today;
}

// Never infer recency from the ID-sorted project list or trust a restored selection.
export async function readWork(
  actor: string,
  signal: AbortSignal,
  selected?: string,
  sports = false,
  cursor: string | null = null,
) {
  const page = selected
    ? null
    : await listProjects(cursor, signal, undefined, false, 5);
  const scoped = page
    ? page.items.filter(
        (item) =>
          item.actor === actor &&
          (!sports || /^max-sports?$/.test(item.module)),
      )
    : [{ id: selected! }];
  const records = await Promise.allSettled(
    scoped.map(async ({ id }) => {
      if (!validProjectRef(id)) throw new Error("Invalid project reference");
      const project = await getProject(id, signal);
      if (
        project.actor !== actor ||
        project.id !== id ||
        (sports && !/^max-sports?$/.test(project.module)) ||
        ![project.steps, project.events, project.dependencies].every(
          Array.isArray,
        )
      )
        throw new Error("Project unavailable");
      return project;
    }),
  );
  const projects: Project[] = [];
  for (const record of records)
    if (record.status === "fulfilled") projects.push(record.value);
  return {
    projects,
    incomplete: projects.length !== records.length,
    next: page?.nextCursor ?? null,
  };
}
