import { createContext } from "react";
import type { StaffRole } from "../security/RolePolicy";
import { resolveWorkspace } from "./workspaces";

const maxProjects: Record<string, string> = {
  sports: "MAX-SPORTS",
  games: "MAX-GAMES",
  media: "MAX-MEDIA",
  sim: "MAX-SIM",
  architect: "MAX-CORE",
};

export type SelectedProject = { id: string; name: string };

// The page publishes only the authorized record it already loaded for display.
export const PublishWorkspaceProject = createContext<(project: SelectedProject | null) => void>(() => {});

export function resolveWorkspaceContext(
  location: { pathname: string; search: string; hash: string },
  role: StaffRole,
  selectedProject: SelectedProject | null = null,
) {
  const { pathname, search, hash } = location;
  const workspace = resolveWorkspace(pathname, search, role, hash);
  const mission = ["/portal/mission-control", "/mission-control", "/governor"].includes(workspace?.route ?? "");
  const params = workspace?.params;
  const projectId = mission ? new URLSearchParams(search).get("project") : null;
  const reference = params?.workflowId ? { kind: "Workflow", id: params.workflowId }
    : params?.id ? { kind: workspace?.id === "ecosystem" ? "Division" : "Product", id: params.id }
    : projectId && /^[A-Za-z0-9_-]{1,120}$/.test(projectId) ? { kind: "Project", id: projectId } : null;
  const project = mission && selectedProject && (!reference || reference.id === selectedProject.id)
    ? selectedProject : null;
  return {
    workspace,
    role,
    project,
    domain: workspace ? maxProjects[workspace.id] : undefined,
    reference,
  };
}

export type WorkspaceContext = ReturnType<typeof resolveWorkspaceContext>;
