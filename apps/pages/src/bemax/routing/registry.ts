import type { PortalTarget } from "./types";

export interface PortalRoute {
  key: PortalTarget;
  path: string;
  title: string;
}

export const PortalRegistry = {
  dashboard: { key: "dashboard", path: "/portal", title: "Dashboard" },
  bemax: { key: "bemax", path: "/portal/bemax", title: "BEEMAX Console" },
  marketplace: { key: "marketplace", path: "/portal/marketplace", title: "Marketplace" },
  products: { key: "products", path: "/portal/products", title: "Products and ICVs" },
  governance: { key: "governance", path: "/portal/governance", title: "Governance" },
  analytics: { key: "analytics", path: "/portal/analytics", title: "Analytics" },
  forecasting: { key: "forecasting", path: "/portal/forecasting", title: "Forecasting" },
  runtime: { key: "runtime", path: "/runtime", title: "Runtime" },
  ecosystem: { key: "ecosystem", path: "/portal/ecosystem", title: "Ecosystem" },
  institute: { key: "institute", path: "/portal/institute", title: "Institute" },
  portfolio: { key: "portfolio", path: "/portal/portfolio", title: "Portfolio" },
  "max-sim": { key: "max-sim", path: "/portal/max-sim", title: "MAX-SIM scenarios" },
  "sports-mission-control": { key: "sports-mission-control", path: "/portal/domains/max-sports/suite/operations", title: "Sports Mission Control" },
  "max-sports": { key: "max-sports", path: "/portal/domains/max-sports", title: "MAX-SPORTS" },
  "max-chess": { key: "max-chess", path: "/portal/domains/max-chess", title: "MAX-CHESS operations" },
  "max-media": { key: "max-media", path: "/portal/mission-control?domain=max-media#projects", title: "MAX-MEDIA projects" },
  "max-games": { key: "max-games", path: "/portal/domains/max-games", title: "MAX-GAMES" },
  topology: { key: "topology", path: "/portal/twin", title: "Ecosystem topology" },
  "mission-control": { key: "mission-control", path: "/portal/mission-control", title: "Mission Control" },
  "security-center": { key: "security-center", path: "/governor/security", title: "Security Center" },
  "governor-dashboard": { key: "governor-dashboard", path: "/portal/governor", title: "Governor Dashboard" },
  architect: { key: "architect", path: "/beemax/architect", title: "Ecosystem topology" },
} as const satisfies Record<PortalTarget, PortalRoute>;
