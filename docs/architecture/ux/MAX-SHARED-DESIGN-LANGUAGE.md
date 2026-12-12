<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:2842a0adb5f5a9fcc37e91c73e8e3718ac7cd35c33d26dd9f01a28c06a714af1 -->

# MAX shared design language

Current comparison at the [inventory revisions](MAX-ECOSYSTEM-INTERFACE-INVENTORY.md). Existing reuse and proposed standards are classified separately.

## WP-UX-004 reference

| Class | Mechanism | Evidence and limit |
| --- | --- | --- |
| INTEGRATED | Grouped navigation and workspace identification | [Workspace metadata](../../../apps/pages/src/routes/workspaces.ts) is consumed by [Sidebar](../../../apps/pages/src/components/Sidebar.tsx) and [MainLayout](../../../apps/pages/src/layouts/MainLayout.tsx). Match aliases and the known Mission Control sections; header renders group and name. Sidebar uses `aria-current` and Governor visibility. The [router guards](../../../apps/pages/src/main.tsx) and Worker decide access independently. |
| INTEGRATED | Companion lifecycle and expansion | One actor keyed [BemaxHud](../../../apps/pages/src/components/bemax/BemaxHud.tsx) persists after first open; normal navigation swaps the Outlet. Expansion is tied to the current location key, hides rather than unmounts the Outlet, renders [BemaxConsole](../../../apps/pages/src/pages/BemaxConsole.tsx) and widens the HUD. There is also a direct console route family. |
| INTEGRATED | Context and focus | [Context resolver](../../../apps/pages/src/routes/workspace-context.ts) supplies role, matched route, known domain, and product/division/workflow/project reference when recognized. [ProjectPanel](../../../apps/pages/src/pages/mission-control/components/ProjectPanel.tsx) publishes its already loaded project. Text sent in chat is unchanged unless the static workspace name is opted in. Return restores the previous scroll and launcher focus; on narrow navigation selection focuses the main landmark. |
| INTEGRATED | Responsive and semantic layout | [Portal CSS](../../../apps/pages/src/styles/portal-shell.css) uses 1120px for the rail and 960px for the nav disclosure; below rail width the companion is inline and height bounded. Centre container queries adapt cards and grids. Skip link, landmark names, status/alert text and visible keyboard focus are implemented. The [WP-UX-004 report](../design/WP-UX-004-INTEGRATED-PORTAL.md#verification) records tested viewports, checks and limitations. |
| IMPLEMENTED | Token and primitive scope | CSS custom properties inside `.portal-shell`: canvas `#10141e`, rail `#151a26`, surface `#1c2332`, raised `#242d40`, border `#384258`, text `#eff2fc`, muted `#b8c4da`; violet, blue, mint, amber, error pink. DM Sans/Manrope, 4px step, generous clamped space, 12px radius, dialog elevation, focus ring. This is scoped CSS plus shared React pieces, not a published token package. |

## Actual families

| Surface | Class | Visual and interaction language |
| --- | --- | --- |
| Portal, Institute, ICVS and Architect | INTEGRATED | Portal frame plus scoped or legacy panels; cards, tables, labeled input, inline preview, status and errors. [AsyncState](../../../apps/pages/src/components/AsyncState.tsx) is used in [Institute](../../../apps/pages/src/pages/Institute.tsx) and [Architect](../../../apps/pages/src/pages/Architect.tsx). The [approval tile](../../../apps/pages/src/components/ApprovalCard.tsx) and [approval view](../../../apps/pages/src/pages/Approvals.tsx) retain domain semantics. |
| Sports and MAX-GAMES | IMPLEMENTED | [Sports landing](../../../apps/pages/src/pages/max-sports.css) uses green-black and moss `#c5db9a`, generous padding and desktop cards; [Sports Suite](../../../apps/pages/src/pages/sports/sports-portal.css) uses cyan `#38bdf8` for selected league. [MAX-GAMES](../../../apps/pages/src/pages/max-games.css) uses cream `#f3f0e5`, moss and rounded green hero; [ProofWorld](../../../apps/pages/src/components/proof-world/proof-world.css) keeps its own map/scene controls. |
| MAX-SIM and Digital Twin | IMPLEMENTED | [MAX-SIM CSS](../../../apps/pages/src/components/max-sim/max-sim.css) has model assumption inputs, meters, nested branch nodes and risk/favorable badges. [TwinGraph](../../../apps/pages/src/pages/TwinGraph.tsx) uses a graph plus source/relationship detail instead of a fixed dashboard. |
| Portal Spatial HUD | IMPLEMENTED | [HUD CSS](../../../apps/pages/src/hud.css) and [renderers](../../../apps/pages/src/spatial/renderers.ts) define the spatial overlay, canvas and panels. [HUD review path](../../../apps/pages/src/pages/BemaxSpatialHUD.tsx) uses a distinct mount and layout; no Portal token inheritance should be assumed. |
| Customer Marketplace | IMPLEMENTED | [Storefront CSS](../../../apps/marketplace/src/style.css) declares cream `#f3f0e5`, moss `#c5db9a`, dark translucent green `#17241edb`, DM Sans/Manrope; 1100/700px adaptations and reduced motion. Independent 3D world palette and local product display, art tools and chess; shared font families are not a shared token dependency. |
| SELENE Wanderer | IMPLEMENTED | [Flutter Material 3 entry](../../../apps/selene_wanderer/lib/main.dart) uses a dark Material theme, moss seed `#b7c997`, Georgia, 24px horizontal and 30px vertical content padding, a 920px maximum column, wrapping choice buttons and web semantics. Choices reset on leaving. Flutter styling and semantics stay local to the host. |
| Demo and observed state | ILLUSTRATIVE | [SportsReplay](../../../apps/pages/src/components/sports-replay/SportsReplay.tsx) uses invented trajectory/positions and local video, not observed player or model evidence. The [Marketplace label](../../../apps/marketplace/src/components/UnifiedHUD.tsx) “LIVE OVERVIEW” accompanies a catalog request, not operational telemetry. |

**IMPLEMENTED:** Root Dart files such as [PortalDashboardView](../../../portal_dashboard_view.dart) and [PortalApiClient](../../../portal_api_client.dart) describe another client surface. The tracked [Flutter app manifest](../../../apps/selene_wanderer/pubspec.yaml) belongs to SELENE and does not mount them. Top-level HUD TSX and the [PPS response file](../../../pps/pages/src/components/bemax/BemaxResponsePanel.tsx) likewise are not evidence of separate apps: Portal’s active imports are under `apps/pages` and Marketplace has its own entry.

## Proposed portable foundation

**PLANNED** for UX-002. A small versioned token schema can export CSS properties, JSON for Tailwind/other web hosts and Dart theme mappings. It should carry semantic roles (canvas, surface, foreground, muted, focus, selected, warning, success, error) and typography, spacing, shape and elevation scales. Hosts map roles to their own palettes and keep ownership of typography, branding and interaction. Use a semantic type ramp with readable body, functional headings, and tabular figures for time and telemetry. Use text plus icon/status indication, source and timestamp; define stale, unavailable, recording, example, loading and verified result separately.

Specify reusable behavior for disclosure, focus return, keyboard order, empty/error states, headings and tables, chart summaries and data alternatives to visual canvases, action preview, cancel and confirmation. Target WCAG 2.2 AA as a design requirement and verify defined routes with keyboard and assistive technology; do not claim conformance from an automated scan alone. Allow host layouts to reflow by available space and keep 2D or text alternatives to immersive experiences.

Define namespaced `projectId` and `workspaceId` and host-owned canonical route identifiers. Publish minimal, audience and consent scoped context through a host adapter. Use explicit capability and provenance receipts from the owner; a theme package should never import an app shell, staff session, provider or transport. Embed a companion only where host identity and governance support it. The customer storefront and game clients remain independent by default.


<!-- /coderabbit-ai-generated:v1 -->
