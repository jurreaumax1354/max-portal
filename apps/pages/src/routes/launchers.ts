import { canShowWorkspace, workspaceGroups } from "./workspaces";
import type { StaffRole } from "../security/RolePolicy";

export const groups = [
  ["Workspace", ["bemax", "dashboard", "mission", "projects", "approvals"]],
  [
    "Ecosystem",
    [
      "ecosystem",
      "sports",
      "games",
      "media",
      "sim",
      "institute",
      "marketplace",
    ],
  ],
  ["Operations", ["runtime", "analytics", "governor", "security", "settings"]],
] as const;

// Reorder the registry, retaining new workspaces automatically.
export function navigation(role: StaffRole) {
  const entries = workspaceGroups
    .flatMap((group) => group.items)
    .filter((item) => canShowWorkspace(item, role));
  const pinned = new Set<string>(groups.flatMap(([, ids]) => [...ids]));
  return [
    ...groups.map(([label, ids]) => ({
      label,
      items: ids.flatMap((id) => entries.filter((item) => item.id === id)),
    })),
    ...workspaceGroups.map(({ label, items }) => ({
      label,
      items: items.filter(
        (item) => !pinned.has(item.id) && canShowWorkspace(item, role),
      ),
    })),
  ].filter((group) => group.items.length);
}
