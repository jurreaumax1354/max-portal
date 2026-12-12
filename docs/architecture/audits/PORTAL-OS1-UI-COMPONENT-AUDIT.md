<!-- coderabbit-ai-generated:v1 -->

# PORTAL OS1 UI COMPONENT AUDIT

**WP001 · baseline** `ec1a3eb082491ab10aa0e61cf006e029100747a0`

## Scope

Staff React application. Inventory paths are relative to apps/pages/src/.

## Shell and workspace ownership

AuthenticatedPortal mounts GovernorLayout, skip link and Outlet. GovernorLayout issues/refreshes sessions with credential fallback on AUTH_NOT_CONFIGURED; the dev Governor shell is not production authentication evidence. MainLayout owns Sidebar, Header, main and scroll behavior. /hud mounts outside MainLayout. RoleHome, GovernorOnly and ArchitectOnly govern presentation; Worker roles remain authoritative.

BEEMAXHome → BemaxConsole → BemaxHud, BemaxOperations and BemaxCommandOperations. BemaxSpatialHUD also mounts BemaxHud in a toggleable aside. BemaxHud parses workspace, sports, project and research intents and retains actor-scoped tab drafts. MaxSports embeds MaxSim along with replay, observations and form labs. Mission Control contains history, topology, security and project panels; it differs from sports MissionControl and MissionControlV2. UniverseMax uses getEcosystem; TwinGraph and ProductTwin query graph/detail separately. MarketplaceOperations is staff administration.

## Interface findings

* Sidebar and console domain rail both navigate domains. Header derives the breadcrumb from the first non-portal segment: nested sports can appear as “Domains”. Search labelled “Search anything” navigates to portfolio. The avatar hardcodes initials and “Governor settings”; the footer labels every MainLayout a Governor workspace.
* PortalDashboard labels sample telemetry; SystemMetricsPanel includes a sample time. SpatialHUDPage changes a mode label to “Active” on selection, even for a node whose telemetry is pending. Header’s notification dot has no count or fetch. Do not interpret these as live availability.
* AsyncState distinguishes first-load failure from a failed refresh with retained data and supports retry. EmptyState requires each caller to render it. With the Worker stopped the console showed explicit 502 states. SystemStatus maps service rows but supplies no dedicated message for a successful empty list.
* Separate shell, HUD, console and sports stylesheets implement distinct layouts. hud.css hides the media panel below 700px; that affordance disappears. At 390×844 the shared browser measured no horizontal document overflow and found one main and a valid skip target. Clipping and keyboard reachability remain unverified. Canvases are hidden from assistive technology: retain equivalent DOM controls and test focus restoration.

**Status and recommendation:** Shell and routes INTEGRATED; dev shell OPERATIONAL locally. Persistent right companion and workspace-aware context PLANNED: MainLayout renders no companion. Pilot the existing BemaxHud alongside Outlet; derive context from canonical route, resource ID and role; reset at actor change. Keep the full console route, drawer on small screens, history and standalone HUD.

## Registered routes (main.tsx)

| Path | Element / gate / redirect |
|---|---|
| /hud | `<BemaxSpatialHUD />` |
| / | `<RoleHome />` |
| /assistant | `<Navigate to="/portal/bemax" replace />` |
| /domains | `<Navigate to="/portal/ecosystem" replace />` |
| /architect | `<Navigate to="/beemax/architect" replace />` |
| /mission-control | `<Navigate to="/portal/mission-control" replace />` |
| /mission-control/history/:workflowId | `<GovernorOnly><HistoricalWorkflowDetailView /></GovernorOnly>` |
| /governor | `<Navigate to="/portal/mission-control" replace />` |
| /governor/security | `<GovernorOnly><SecurityDashboard /></GovernorOnly>` |
| /portal/dashboard | `<PortalDashboard />` |
| /portal/mission-control | `<GovernorOnly><MissionControlPage /></GovernorOnly>` |
| /portal/bemax | `<BEEMAXHome />` |
| /portal/products | `<Products />` |
| /portal/products/:id | `<ProductDetail />` |
| /portal/pipeline | `<Pipeline />` |
| /portal/analytics | `<Analytics />` |
| /portal/revenue | `<Revenue />` |
| /portal/recommendations | `<Recommendations />` |
| /portal | `<Ecosystem />` |
| /portal/ecosystem | `<Ecosystem />` |
| /portal/governor | `<GovernorOnly><GovernorHome /></GovernorOnly>` |
| /portal/divisions/:id | `<DivisionCentre />` |
| /portal/institute | `<Institute />` |
| /portal/intelligence | `<Intelligence />` |
| /portal/products/:id/twin | `<ProductTwin />` |
| /portal/twin | `<TwinGraph />` |
| /portal/workers | `<ExecutionWorkers />` |
| /portal/marketplace | `<MarketplaceOperations />` |
| /portal/factory | `<Orchestration />` |
| /portal/portfolio | `<Portfolio />` |
| /portal/publishing | `<Publishing />` |
| /portal/departments | `<Departments />` |
| /portal/approvals | `<Approvals />` |
| /portal/forecasting | `<Forecasting />` |
| /portal/max-sim | `<MaxSim />` |
| /portal/domains/max-sports | `<MaxSports />` |
| /portal/domains/max-sports/suite/* | `<SportsPortalRouter />` |
| /portal/domains/max-games | `<MaxGames />` |
| /dashboard | `<PortalDashboard />` |
| /bemax | `<BEEMAXHome />` |
| /beemax | `<BEEMAXHome />` |
| /beemax/modules | `<Modules />` |
| /beemax/architect | `<ArchitectOnly><Architect /></ArchitectOnly>` |
| /beemax/universe | `<UniverseMax />` |
| /portfolio | `<Portfolio />` |
| /pipeline | `<Pipeline />` |
| /products | `<Products />` |
| /products/:id | `<ProductDetail />` |
| /approvals | `<Approvals />` |
| /runtime | `<Runtime />` |
| /orchestration | `<Orchestration />` |
| /analytics | `<Analytics />` |
| /departments | `<Departments />` |
| /forecasting | `<Forecasting />` |
| /governance | `<GovernorOnly><Governance /></GovernorOnly>` |
| /publishing | `<Publishing />` |
| /revenue | `<Revenue />` |
| /recommendations | `<Recommendations />` |
| /settings | `<Settings />` |
| /* | `<><h1>Page not found</h1><Link to="/">Return to dashboard</Link></>` |

## Component, navigation and client inventory

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c5b5be15b9195e6d95a08fcf9099943491c278aa784d6e1607fb12352748133d -->

| Area | Files relative to area |
|---|---|
| layouts | `GovernorLayout.tsx`, `MainLayout.tsx` |
| components | `ApprovalCard.tsx`, `AsyncState.tsx`, `BemaxLogoCanvas.tsx`, `Header.tsx`, `Icon.tsx`, `MetricTile.tsx`, `ModuleGraph.tsx`, `OwnerUpload.tsx`, `PipelineBoard.tsx`, `ProcessStates.tsx`, `ProductCard.tsx`, `RefreshControl.tsx`, `SellerReview.tsx`, `Sidebar.tsx`, `SimulationRegistration.tsx`, `SubstrateRecovery.tsx`, `SystemStatus.tsx`, `TelemetryStatsPanel.tsx`, `UniverseSummary.tsx`, `bemax/BemaxCommandOperations.tsx`, `bemax/BemaxHud.tsx`, `bemax/BemaxLinkedText.tsx`, `bemax/BemaxMemoryPanel.tsx`, `bemax/BemaxOperations.tsx`, `bemax/BemaxProjectTracker.tsx`, `bemax/BemaxPromptInput.tsx`, `bemax/BemaxResponsePanel.tsx`, `bemax/BemaxToolPanel.tsx`, `bemax/SportsGameForm.tsx`, `max-sim/MaxSimTree.tsx`, `max-sim/ScenarioLab.tsx`, `max-sim/scenario-lab.ts`, `project-status.ts`, `proof-world/ProofWorldPanel.tsx`, `proof-world/WorldScene.tsx`, `sports-form/SportsFormLab.tsx`, `sports-observations/SportsObservations.tsx`, `sports-replay/ReplayScene.tsx`, `sports-replay/SportsReplay.tsx`, `sports-replay/demo-play.ts` |
| hooks | `useApi.ts`, `useInstantSpace.ts`, `useSports.ts`, `useTabDraft.ts` |
| api | `analytics.ts`, `approvals.ts`, `bemax-commands.ts`, `bemax.ts`, `client.ts`, `operations.ts`, `pipeline.ts`, `portalClient.ts`, `products.ts`, `projects.ts`, `telemetry.ts`, `universe.ts`, `workflows.ts` |
| security | `RolePolicy.ts` |
| bemax/routing | `intent-parser.ts`, `portal-router.ts`, `project-command.ts`, `registry.ts`, `research-command.ts`, `simulation-command.ts`, `sports-response.ts`, `types.ts` |
| pages/mission-control | `HistoricalWorkflowDetailView.tsx`, `MissionControlPage.tsx`, `SecurityDashboard.tsx`, `components/ActivityFeed.tsx`, `components/CommandBar.tsx`, `components/DeclaredTopologyPanel.tsx`, `components/DiscoveryResult.tsx`, `components/EcosystemOverview.tsx`, `components/GovernancePanel.tsx`, `components/HistoricalWorkflowPanel.tsx`, `components/ICVStatusPanel.tsx`, `components/ModuleStatusPanel.tsx`, `components/ProjectPanel.tsx`, `components/ResearchRuntimePanel.tsx`, `components/SecurityOperations.tsx`, `components/SystemMetricsPanel.tsx`, `components/TopologyGraph.tsx`, `components/WorkflowPanel.tsx`, `components/project-step-order.ts`, `types.ts` |
| pages/sports | `AccuracyCenter.tsx`, `AccuracyClvSummary.tsx`, `GameCenter.tsx`, `LeagueFilterBar.tsx`, `MissionControl.tsx`, `MissionControlV2.tsx`, `PredictionClvPanel.tsx`, `PredictionStudio.tsx`, `SimulationStudio.tsx`, `SportsOperations.tsx`, `SportsPortalRouter.tsx` |
| spatial | `SpatialWSManager.ts`, `protocol.ts`, `renderers.ts` |

## Nested sports routes

pages/sports/SportsPortalRouter.tsx maps the suite index and games to GameCenter, predictions to PredictionStudio, simulations to SimulationStudio, accuracy to AccuracyCenter and operations to SportsOperations. The fallback also renders GameCenter. The existence of MissionControl.tsx or MissionControlV2.tsx in the same directory is not proof that either owns the operations tab.

<!-- /coderabbit-ai-generated:v1 -->
