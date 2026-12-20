import { matchPath } from "react-router-dom";
import { PortalRegistry } from "../bemax/routing/registry";
import type { StaffRole } from "../security/RolePolicy";

type Workspace = {
  id: string;
  label: string;
  to: string;
  icon: string;
  aliases?: string[];
  governor?: boolean;
};

export const workspaceGroups: { label: string; tone: string; items: Workspace[] }[] = [
  { label: "MAX ecosystem", tone: "blue", items: [
    { id: "dashboard", label: "Dashboard", to: "/portal/dashboard", icon: "dashboard", aliases: ["/dashboard"] },
    { id: "ecosystem", label: "MAX Universe", to: "/portal/ecosystem", icon: "globe", aliases: ["/portal", "/domains", "/portal/divisions/:id"] },
    { id: "universe", label: "Universe-MAX", to: "/beemax/universe", icon: "globe" },
  ] },
  { label: "Intelligence & tools", tone: "violet", items: [
    { id: "bemax", label: "BE-MAX", to: PortalRegistry.bemax.path, icon: "spark", aliases: ["/beemax", "/bemax", "/assistant"] },
    { id: "intelligence", label: "Intelligence reports", to: "/portal/intelligence", icon: "analytics" },
    { id: "spatial", label: "Spatial HUD", to: "/hud", icon: "spark" },
  ] },
  { label: "Governor & oversight", tone: "amber", items: [
    { id: "governor", label: "Governor console", to: "/portal/governor", icon: "governance", governor: true },
    { id: "mission", label: "Mission Control", to: "/portal/mission-control", icon: "dashboard", governor: true, aliases: ["/mission-control", "/governor", "/mission-control/history/:workflowId"] },
    { id: "security", label: "Security Center", to: "/governor/security", icon: "governance", governor: true },
  ] },
  { label: "Governance & approvals", tone: "amber", items: [
    { id: "approvals", label: "Approvals", to: "/approvals", icon: "approvals", aliases: ["/portal/approvals"] },
    { id: "governance", label: "Governance", to: "/governance", icon: "governance", governor: true },
  ] },
  { label: "Projects & workspaces", tone: "mint", items: [
    { id: "projects", label: "Projects", to: "/portal/mission-control#projects", icon: "portfolio", governor: true },
    { id: "pipeline", label: "Pipeline", to: "/pipeline", icon: "pipeline", aliases: ["/portal/pipeline"] },
    { id: "factory", label: "Product factory", to: "/orchestration", icon: "spark", aliases: ["/portal/factory"] },
    { id: "publishing", label: "Publishing", to: "/publishing", icon: "globe", aliases: ["/portal/publishing"] },
  ] },
  { label: "MAX applications", tone: "mint", items: [
    { id: "virtual", label: "MAX VIRTUAL", to: "/portal/domains/max-virtual", icon: "spark", aliases: ["/portal/domains/max-virtual/*"] },
    { id: "sports", label: "MAX-SPORTS", to: "/portal/domains/max-sports", icon: "globe", aliases: ["/portal/domains/max-sports/suite/*", "/portal/domains/max-sports/replay"] },
    { id: "games", label: "MAX-GAMES", to: "/portal/domains/max-games", icon: "products" },
    { id: "sim", label: "MAX-SIM", to: "/portal/max-sim", icon: "spark" },
    { id: "media", label: "MAX-MEDIA", to: PortalRegistry["max-media"].path, icon: "globe", governor: true },
    { id: "institute", label: "Institute & USS", to: "/portal/institute", icon: "governance" },
  ] },
  { label: "Core & capabilities", tone: "violet", items: [
    { id: "icvs", label: "ICVS & ICVs", to: "/portal/mission-control#icvs", icon: "pipeline", governor: true },
    { id: "modules", label: "Module catalog", to: "/beemax/modules", icon: "products" },
    { id: "architect", label: "MAX-CORE Architect", to: "/beemax/architect", icon: "code", governor: true, aliases: ["/architect"] },
  ] },
  { label: "Products", tone: "blue", items: [
    { id: "products", label: "Products", to: "/products", icon: "products", aliases: ["/portal/products", "/products/:id", "/portal/products/:id"] },
    { id: "marketplace", label: "Marketplace operations", to: "/portal/marketplace", icon: "products" },
    { id: "twin", label: "Digital Twin", to: "/portal/twin", icon: "portfolio", aliases: ["/portal/products/:id/twin"] },
  ] },
  { label: "Insights", tone: "violet", items: [
    { id: "portfolio", label: "Portfolio", to: "/portfolio", icon: "portfolio", aliases: ["/portal/portfolio"] },
    { id: "analytics", label: "Analytics", to: "/analytics", icon: "analytics", aliases: ["/portal/analytics"] },
    { id: "revenue", label: "Revenue", to: "/revenue", icon: "analytics", aliases: ["/portal/revenue"] },
    { id: "recommendations", label: "Recommendations", to: "/recommendations", icon: "spark", aliases: ["/portal/recommendations"] },
    { id: "forecasting", label: "Forecasting", to: "/forecasting", icon: "forecasting", aliases: ["/portal/forecasting"] },
  ] },
  { label: "Runtime & settings", tone: "blue", items: [
    { id: "runtime", label: "Runtime", to: "/runtime", icon: "health" },
    { id: "workers", label: "Execution workers", to: "/portal/workers", icon: "health" },
    { id: "departments", label: "Departments", to: "/departments", icon: "departments", aliases: ["/portal/departments"] },
    { id: "settings", label: "Settings", to: "/settings", icon: "settings" },
  ] },
];

export function canShowWorkspace(item: Workspace, role: StaffRole) {
  return !item.governor || role === "Governor";
}

export function resolveWorkspace(pathname: string, search: string, role: StaffRole, hash = "") {
  const mission = matchPath("/portal/mission-control", pathname);
  const media = mission && new URLSearchParams(search).get("domain") === "max-media";
  const section = mission && (hash === "#icvs" ? "icvs" : media ? "media" : hash === "#projects" ? "projects" : "mission");
  for (const group of workspaceGroups) {
    for (const item of group.items) {
      if (!canShowWorkspace(item, role)) continue;
      const canonical = item.to.split(/[?#]/, 1)[0]!;
      if (canonical === "/portal/mission-control" && mission && item.id !== section) continue;
      const match = [canonical, ...(item.aliases ?? [])]
        .map((path) => matchPath(path, pathname)).find((candidate) => candidate !== null);
      if (match) return { ...item, group: group.label, tone: group.tone, route: match.pattern.path, params: match.params };
    }
  }
  return undefined;
}
