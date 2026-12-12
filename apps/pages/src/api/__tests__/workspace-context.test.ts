import { describe, expect, it } from "vitest";
import { portableContext, resolveWorkspaceContext, workspaceMessage } from "../../routes/workspace-context";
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

describe("MAX context 1.0 pilot", () => {
  const media = new URL("https://portal.test/portal/mission-control?domain=max-media&project=p1#projects");
  const record = { id: "p1", module: "max-media", name: "Private title", observedAt: 1000 };
  const current = resolveWorkspaceContext(media, "Governor", record, 1100);

  it("separates the authorized object from a URL hint and the opt-in label", () => {
    expect(portableContext(resolveWorkspaceContext(media, "Governor"))).not.toHaveProperty("object");
    expect(portableContext(current)).toEqual({ version: "1.0.0", source: "portal-os1:project-panel",
      workspaceId: "portal-os1:media", projectId: "max:media", label: "MAX-MEDIA", freshness: "current",
      sharing: "private", object: { kind: "Project", id: "p1", observedAt: 1000 } });
    expect(workspaceMessage("Help", portableContext(current))).toBe("Help");
    expect(workspaceMessage("Help", portableContext(current, true), 1100)).toBe("Workspace: MAX-MEDIA\n\nHelp");
  });

  it("checks project freshness at submission even if the projection has not rerendered", () => {
    const optedIn = portableContext(current, true);
    expect(workspaceMessage("Help", optedIn, 30_999)).toBe("Workspace: MAX-MEDIA\n\nHelp");
    expect(workspaceMessage("Help", optedIn, 31_000)).toBe("Help");
    expect(workspaceMessage("Help", optedIn, 999)).toBe("Help");
  });

  it("keeps MAX-SIM local for Read Only and drops previous project data", () => {
    const sim = portableContext(context("/portal/max-sim?project=p1", "Read Only", record), true);
    expect(sim).toMatchObject({ projectId: "max:sim", workspaceId: "portal-os1:sim", sharing: "private" });
    expect(sim).not.toHaveProperty("object");
    expect(workspaceMessage("Help", sim)).toBe("Help");
    expect(portableContext(context("/assistant"))).toEqual(portableContext(context("/bemax")));
  });

  it.each([
    ["missing", undefined, "missing"],
    ["unknown", context("/unregistered"), "unknown"],
    ["unauthorised", resolveWorkspaceContext(media, "Operator", record), "unknown"],
    ["stale", resolveWorkspaceContext(media, "Governor", record, 31000), "stale"],
    ["unavailable", resolveWorkspaceContext(media, "Governor", { id: "p1", state: "unavailable" }), "unavailable"],
    ["foreign module", resolveWorkspaceContext(media, "Governor", { ...record, module: "max-games" }, 1100), "unavailable"],
    ["future timestamp", resolveWorkspaceContext(media, "Governor", record, 999), "unavailable"],
  ] as const)("withholds %s records and never creates a grant", (_, resolved, expected) => {
    const value = portableContext(resolved, true);
    expect(value).toMatchObject({ freshness: expected, sharing: "private" });
    expect(JSON.stringify(value)).not.toMatch(/p1|Private title|permission|authority|capability|role/i);
    expect(workspaceMessage("Help", value)).toBe("Help");
  });
});
