import { expect, it } from "vitest";
import { navigation } from "../../apps/pages/src/routes/launchers";
import { resolveWorkspace, workspaceGroups } from "../../apps/pages/src/routes/workspaces";

it.each(["Governor", "Admin", "Operator", "Read Only"] as const)(
  "retains each authorized workspace exactly once for %s",
  role => {
    const ids = navigation(role).flatMap(group => group.items.map(item => item.id));
    const allowed = workspaceGroups.flatMap(group => group.items)
      .filter(item => !item.governor || role === "Governor");
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual(allowed.map(item => item.id).sort());
    expect(ids.includes("projects")).toBe(role === "Governor");
    expect(ids).toEqual(expect.arrayContaining(["bemax", "settings", "runtime"]));
  },
);

it("keeps a project page distinct from domain discovery and ICV nodes", () => {
  const items = navigation("Governor").flatMap(group => group.items);
  for (const id of ["media", "projects", "icvs"]) {
    const url = new URL(items.find(item => item.id === id)!.to, "https://portal.example");
    url.searchParams.set("project", "fixture");
    expect(resolveWorkspace(url.pathname, url.search, "Governor", url.hash)?.id).toBe(id);
    expect(resolveWorkspace(url.pathname, url.search, "Read Only", url.hash)).toBeUndefined();
  }
});
