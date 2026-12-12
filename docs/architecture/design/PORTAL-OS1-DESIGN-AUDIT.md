<!-- coderabbit-ai-generated:v1 -->

# Portal-OS1 design audit

Baseline: `3da74d7bcc8151843d8121768300cd891030ade0`. The browser entry and all route definitions were in [main.tsx](../../../apps/pages/src/main.tsx). The checkout had `components/`, `layouts/` and `pages/` under `apps/pages/src/`; CSS lived beside entry and feature files. The package adds `routes/` for presentation metadata and `styles/` for shared shell styles. It does not move the Router or change its path declarations. Worker contracts live in `apps/worker/src/routes/` and the existing BEEMAX runtime in `apps/worker/src/bemax/`.

## Route-to-component inventory

All routes below are under the existing GovernorLayout staff session. “Governor” means the route is additionally guarded on the client; route access alone does not grant API permissions. The [navigation map](MAX-UX-INFORMATION-ARCHITECTURE.md) records group ownership.

| Route(s) | Existing component and dependencies |
| --- | --- |
| `/` | RoleHome → Governor: `/beemax`; other staff: `/portal/ecosystem` |
| `/portal/dashboard`, `/dashboard` | PortalDashboard → Dashboard, telemetry panels, portfolio, deployment, approval and health read APIs |
| `/portal/bemax`, `/beemax`, `/bemax`; redirect `/assistant` | BEEMAXHome → BemaxConsole, BemaxHud, BemaxOperations, BemaxCommandOperations; actor-bound history and drafts, command and reasoning APIs |
| `/hud` | BemaxSpatialHUD → SpatialHUDPage and BemaxHud; managed canvas, separate overlay and local/connected rendering modes |
| `/portal/intelligence` | Intelligence, strategic intelligence and portfolio APIs |
| `/portal/governor` | GovernorHome, Governor, ecosystem and governance reads |
| `/portal/mission-control`; redirects `/mission-control`, `/governor` | MissionControlPage, Governor, existing registry, workflows, ICV, command, project and audit panels; `?domain=max-media#projects` opens media projects |
| `/mission-control/history/:workflowId` | HistoricalWorkflowDetailView, Governor, history through existing workflow APIs |
| `/governor/security` | SecurityDashboard, Governor, existing security/audit API |
| `/governance` | Governance, Governor, governance and control endpoints |
| `/portal/approvals`, `/approvals` | Approvals, API role gates for decisions |
| `/portal`, `/portal/ecosystem`; redirect `/domains` | Ecosystem → UniverseSummary and SystemStatus; division and product data |
| `/portal/divisions/:id` | DivisionCentre, role-filtered domain data |
| `/beemax/universe`; `/beemax/modules` | UniverseMax and Modules, ecosystem views and declared module registry |
| `/beemax/architect`; redirect `/architect` | Architect, RolePolicy requires Governor; topology and kernel visibility |
| `/portal/domains/max-sports`; `/portal/domains/max-sports/suite/*` | MaxSports and SportsPortalRouter; suite index/games, predictions, simulations, accuracy, operations; sports, replay and model APIs |
| `/portal/domains/max-games`; `/portal/max-sim` | MaxGames (ProofWorld, Wardrobe); MaxSim (ScenarioLab on MAX-CORE, recorded scenario tree); existing API authorization and explicit local simulation labels |
| `/portal/institute` | Institute, USS and related workforce workflows |
| `/portal/products`, `/products`; both `/:id` detail paths | Products and ProductDetail; product modules, release and lifecycle workflows |
| `/portal/twin`; `/portal/products/:id/twin` | TwinGraph and ProductTwin; graph and product detail data; graph `root` filter |
| `/portal/marketplace` | MarketplaceOperations; staff analytics, Governor upload/review and an external storefront link |
| `/portal/pipeline`, `/pipeline`; `/portal/factory`, `/orchestration` | Pipeline and Orchestration; board and factory workflows |
| `/portal/workers`; `/runtime`; `/portal/publishing`, `/publishing` | ExecutionWorkers, Runtime, Publishing; stored process state, infrastructure and release workflows |
| `/portal/portfolio`, `/portfolio`; `/portal/analytics`, `/analytics`; `/portal/revenue`, `/revenue` | Portfolio, Analytics, Revenue; reporting APIs; `q` portfolio filter |
| `/portal/recommendations`, `/recommendations`; `/portal/forecasting`, `/forecasting` | Recommendations and Forecasting, existing analytics reads and decision workflows |
| `/portal/departments`, `/departments`; `/settings`; unmatched paths | Departments, Settings and the existing not-found view |

## Consumers and consolidation decisions

- MainLayout is the common staff shell; GovernorLayout owns identity and sign-out. The old Sidebar offered a flat list and separate Operations rail, while Header derived a label from the first path segment. Mobile showed horizontal strips and hid account actions. Group metadata now supplies both the rail and the header, with the original Router and access checks intact.
- BemaxHud had three mounts: full console, staff Marketplace operations and Spatial HUD. The shell replaces the first two. Spatial HUD keeps its renderer and specialized overlay. An inactive summary component named BemaxHome and top-level HUD files are outside the active route tree; they were not used as replacements.
- The Dashboard labeled itself Mission Control, showed a static platform inventory and led with a matrix containing illustrative health values. The operations dashboard now has its own title and recorded overview. Diagnostics remain available without the illustrative health labels.
- The console repeated primary navigation in a domain strip. The grouped rail now carries those links. Mission Control keeps local workflow shortcuts and anchors used in operational flows; sports keeps its suite tabs.
- Shared legacy CSS had light and dark overrides, multiple breakpoints and page-specific cards. The Portal skin uses scoped tokens and container queries for the common primitives. Product/graph views, sports studio, simulation, game rendering and spatial surfaces retain their domain-specific layouts.
- Marketplace storefront is a separate workspace at `apps/marketplace`. The staff operations page uses its existing services and storefront link; the storefront source and layout are untouched.
