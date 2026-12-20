import { createContext } from "react";
import type { StaffRole } from "../security/RolePolicy";
import { resolveWorkspace } from "./workspaces";

const maxProjects: Record<string, string> = {
  virtual: "MAX-VIRTUAL",
  sports: "MAX-SPORTS",
  games: "MAX-GAMES",
  media: "MAX-MEDIA",
  sim: "MAX-SIM",
  architect: "MAX-CORE",
};

export const projectLifetimeMs = 30_000;

function observationFreshness(observedAt: number, now: number) {
  const age = now - observedAt;
  if (!Number.isFinite(age) || age < 0 || observedAt <= 0) return "unavailable";
  return age >= projectLifetimeMs ? "stale" : "current";
}

export type SelectedProject =
  | { id: string; name: string; module?: string; observedAt?: number }
  | { id: string; state: "unavailable" | "stale" };

export type PortableContext = {
  version: "1.0.0";
  source: "portal-os1:router" | "portal-os1:project-panel";
  freshness: "current" | "missing" | "unknown" | "stale" | "unavailable";
  sharing: "private" | "workspace-label";
  workspaceId?: `portal-os1:${string}`;
  projectId?: `max:${string}`;
  label?: string;
  object?: { kind: "Project"; id: string; observedAt: number };
};

// The page publishes only the authorized record it already loaded for display.
export const PublishWorkspaceProject = createContext<(project: SelectedProject | null) => void>(() => {});

export function resolveWorkspaceContext(
  location: { pathname: string; search: string; hash: string },
  role: StaffRole,
  selectedProject: SelectedProject | null = null,
  now = Date.now(),
) {
  const { pathname, search, hash } = location;
  const workspace = resolveWorkspace(pathname, search, role, hash);
  const mission = ["/portal/mission-control", "/mission-control", "/governor"].includes(workspace?.route ?? "");
  const params = workspace?.params;
  const projectId = mission ? new URLSearchParams(search).get("project") : null;
  const reference = params?.workflowId ? { kind: "Workflow", id: params.workflowId }
    : params?.id ? { kind: workspace?.id === "ecosystem" ? "Division" : "Product", id: params.id }
    : projectId && /^[A-Za-z0-9_-]{1,120}$/.test(projectId) ? { kind: "Project", id: projectId } : null;
  const selection = mission && selectedProject && (!projectId || projectId === selectedProject.id)
    ? selectedProject : null;
  let projectState: "stale" | "unavailable" | undefined;
  if (selection && "state" in selection) projectState = selection.state;
  else if (selection && workspace?.id === "media" && selection.module !== "max-media") projectState = "unavailable";
  else if (selection?.observedAt !== undefined) {
    const freshness = observationFreshness(selection.observedAt, now);
    if (freshness !== "current") projectState = freshness;
  }
  const project = selection && "name" in selection && !projectState ? selection : null;
  return {
    projectState,
    workspace,
    role,
    project,
    domain: workspace ? maxProjects[workspace.id] : undefined,
    reference,
  };
}

export type WorkspaceContext = ReturnType<typeof resolveWorkspaceContext>;

// Only publish an object from ProjectPanel. A route parameter is a navigation hint.
export function portableContext(context: WorkspaceContext | undefined, includeLabel = false): PortableContext {
  const base = { version: "1.0.0", source: "portal-os1:router", sharing: "private" } as const;
  if (!context) return { ...base, freshness: "missing" };
  const { workspace, project, projectState, domain } = context;
  if (!workspace) return { ...base, freshness: "unknown" };
  const observed = project?.observedAt;
  const object = project && observed !== undefined
    ? { kind: "Project" as const, id: project.id, observedAt: observed } : undefined;
  const freshness = projectState ?? (project && !object ? "unknown" : "current");
  return {
    ...base,
    source: project || projectState ? "portal-os1:project-panel" : base.source,
    workspaceId: `portal-os1:${workspace.id}`,
    projectId: project?.module === "max-media" ? "max:media" : domain ? `max:${domain.slice(4).toLowerCase()}` : "max:portal-os1",
    label: workspace.label,
    freshness,
    sharing: includeLabel && context.role !== "Read Only" && freshness === "current" ? "workspace-label" : "private",
    ...(object ? { object } : {}),
  };
}

export function workspaceMessage(prompt: string, context: PortableContext, now = Date.now()) {
  // Rendering and project refresh timers can lag behind the submission event.
  if (context.object && observationFreshness(context.object.observedAt, now) !== "current") return prompt;
  return context.sharing === "workspace-label" && context.freshness === "current" && context.label
    ? `Workspace: ${context.label}\n\n${prompt}` : prompt;
}
