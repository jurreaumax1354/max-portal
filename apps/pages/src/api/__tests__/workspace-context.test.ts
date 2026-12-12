import { describe, expect, it } from "vitest";
import { resolveWorkspaceContext } from "../../routes/workspace-context";
import { canShowWorkspace, workspaceGroups } from "../../routes/workspaces";
import type { StaffRole } from "../../security/RolePolicy";

const context = (url: string, role: StaffRole = "Governor", project: { id: string; name: string } | null = null) =>
  resolveWorkspaceContext(new URL(url, "https://portal.test"), role, project);

describe("Portal workspace context", () => {
  it("resolves canonical routes, legacy aliases and specialized descendants", () => {
    expect(context("/assistant").workspace?.id).toBe("bemax");
    expect(context("/portal/domains/max-sports/suite/predictions")).toMatchObject({
      domain: "MAX-SPORTS", workspace: { id: "sports" },
    });
    expect(context("/portal/products/p1/twin").reference).toEqual({ kind: "Product", id: "p1" });
    expect(context("/mission-control/history/workflow-1").reference).toEqual({ kind: "Workflow", id: "workflow-1" });
  });

  it("uses recognized Mission Control sections and only associates the matching selected project", () => {
    const project = { id: "local-project", name: "Authorized local project" };
    expect(context("/portal/mission-control#icvs").workspace?.id).toBe("icvs");
    expect(context("/portal/mission-control#projects", "Governor", project)).toMatchObject({ project, workspace: { id: "projects" } });
    expect(context("/portal/mission-control?domain=max-media&project=another#projects", "Governor", project)).toMatchObject({
      project: null, domain: "MAX-MEDIA", workspace: { id: "media" }, reference: { kind: "Project", id: "another" },
    });
    expect(context("/portal/max-sim?project=local-project", "Governor", project)).toMatchObject({ project: null, reference: null });
  });

  it.each(["Read Only", "Operator", "Admin"] as const)("conceals Governor navigation and context for %s", (role) => {
    const visible = workspaceGroups.flatMap(({ items }) => items.filter((item) => canShowWorkspace(item, role)).map(({ id }) => id));
    expect(visible).toContain("approvals");
    for (const id of ["mission", "media", "projects", "architect", "icvs", "governor", "security", "governance"]) expect(visible).not.toContain(id);
    expect(context("/portal/mission-control?domain=max-media&project=secret#projects", role, { id: "secret", name: "Secret project" }))
      .toMatchObject({ workspace: undefined, domain: undefined, project: null, reference: null });
  });
});
