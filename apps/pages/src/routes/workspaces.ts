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
  { label: "Home", tone: "blue", items: [
    { id: "dashboard", label: "Dashboard", to: "/portal/dashboard", icon: "dashboard", aliases: ["/dashboard"] },
  ] },
  { label: "Intelligence", tone: "violet", items: [
    { id: "bemax", label: "BE-MAX", to: PortalRegistry.bemax.path, icon: "spark", aliases: ["/beemax", "/bemax", "/assistant"] },
    { id: "intelligence", label: "Intelligence reports", to: "/portal/intelligence", icon: "analytics" },
    { id: "spatial", label: "Spatial HUD", to: "/hud", icon: "spark" },
  ] },
  { label: "Control", tone: "amber", items: [
    { id: "governor", label: "Governor console", to: "/portal/governor", icon: "governance", governor: true },
    { id: "mission", label: "Mission Control", to: "/portal/mission-control", icon: "dashboard", governor: true, aliases: ["/mission-control", "/governor", "/mission-control/history/:workflowId"] },
    { id: "security", label: "Security Center", to: "/governor/security", icon: "governance", governor: true },
    { id: "approvals", label: "Approvals", to: "/approvals", icon: "approvals", aliases: ["/portal/approvals"] },
    { id: "governance", label: "Governance", to: "/governance", icon: "governance", governor: true },
  ] },
  { label: "Execution", tone: "mint", items: [
    { id: "pipeline", label: "Pipeline", to: "/pipeline", icon: "pipeline", aliases: ["/portal/pipeline"] },
    { id: "factory", label: "Product factory", to: "/orchestration", icon: "spark", aliases: ["/portal/factory"] },
    { id: "workers", label: "Execution workers", to: "/portal/workers", icon: "health" },
    { id: "runtime", label: "Runtime", to: "/runtime", icon: "health" },
    { id: "publishing", label: "Publishing", to: "/publishing", icon: "globe", aliases: ["/portal/publishing"] },
  ] },
  { label: "Ecosystem", tone: "mint", items: [
    { id: "ecosystem", label: "MAX Universe", to: "/portal/ecosystem", icon: "globe", aliases: ["/portal", "/domains", "/portal/divisions/:id"] },
    { id: "universe", label: "Universe-MAX", to: "/beemax/universe", icon: "globe" },
    { id: "sports", label: "MAX-SPORTS", to: "/portal/domains/max-sports", icon: "globe", aliases: ["/portal/domains/max-sports/suite/*"] },
    { id: "games", label: "MAX-GAMES", to: "/portal/domains/max-games", icon: "products" },
    { id: "sim", label: "MAX-SIM", to: "/portal/max-sim", icon: "spark" },
    { id: "media", label: "MAX-MEDIA", to: PortalRegistry["max-media"].path, icon: "globe", governor: true },
    { id: "institute", label: "Institute & USS", to: "/portal/institute", icon: "governance" },
    { id: "modules", label: "Module catalog", to: "/beemax/modules", icon: "products" },
    { id: "architect", label: "Architect", to: "/beemax/architect", icon: "code", governor: true, aliases: ["/architect"] },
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
  { label: "Configuration", tone: "blue", items: [
    { id: "departments", label: "Departments", to: "/departments", icon: "departments", aliases: ["/portal/departments"] },
    { id: "settings", label: "Settings", to: "/settings", icon: "settings" },
  ] },
];

export function canShowWorkspace(item: Workspace, role: StaffRole) {
  return !item.governor || role === "Governor";
}

export function resolveWorkspace(pathname: string, search: string, role: StaffRole) {
  const media = matchPath("/portal/mission-control", pathname) && new URLSearchParams(search).get("domain") === "max-media";
  for (const group of workspaceGroups) {
    const item = group.items.find((item) => canShowWorkspace(item, role) && (
      item.id === "media" ? media :
      !(media && item.id === "mission") && [item.to, ...(item.aliases ?? [])].some((path) => matchPath(path, pathname))
    ));
    if (item) return { ...item, group: group.label, tone: group.tone };
  }
  return undefined;
}
