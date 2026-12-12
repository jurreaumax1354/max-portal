<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:65a2a263b5cfbdee2e4efecdb5ed7a50d41b88a5348719a855f91c99702725bb -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4572e7df7fb52090d519437dcd812509686cb50e5c6492f2e161fa1f274798dc -->

# MAX ecosystem interface inventory

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:303f13cdb2b29069675a245799d2e559d59e81f781f70ed3e00f02ceac9cea5f -->

**Package:** MAX-ECOSYSTEM-UX-001 · **Evidence date:** 2026-12-12 UTC.


<!-- /coderabbit-ai-generated:v1 -->
**Reference revision:** `c53d0044bda7f79c8bae48d1df5a5de5d356a729`. Its tracked tree is identical to `main` at `c0a0f887128c962b95b29d3a1eef0e9c78b78f25`, the [WP-UX-004 merge](https://github.com/jurreaumax1354/max-portal/pull/21).

Scope: `jurreaumax1354/max-portal` only. Evidence comes from its tracked applications, services, specifications and registries. Worker names indicate deployment configuration. Live deployment and implementations in other repositories are outside scope and remain **UNKNOWN** here.

| Classification | Meaning in this audit |
| --- | --- |
| IMPLEMENTED | Source exists at the cited revision. |
| INTEGRATED | A named caller imports, mounts, routes to, or invokes the capability. |
| OPERATIONAL | Behavior was observed in a named environment. |
| VERIFIED | A defined criterion passed. |
| PLANNED | A documented intention without an established implementation of that intention. |
| ILLUSTRATIVE | Example, fixture or prototype behavior that cannot substantiate a real result. |
| UNKNOWN | The available evidence cannot establish the claim. |

## Connected repository: jurreaumax1354/max-portal

All application routes below are relative to their owning origin. Portal entries share the React/TypeScript/Vite staff shell unless noted. The source of Portal routes and role guards is [main.tsx](../../../apps/pages/src/main.tsx); the customer app uses an independent React Router in its [entry](../../../apps/marketplace/src/main.tsx). Local affordances are described from source; this table is not an accessibility certification.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9f9c4b3710d8c1aca65ed6c71a532d0111dd3f47ffca775094e54be4920ee9bf -->

| Project | Class | Surface, design and interaction | Source and runtime ownership |
| --- | --- | --- | --- |
| MAX / Adaptive Digital Cognitive Architecture | PLANNED | [UMBRELLA](../umbrella-constitution.md) frames the programme. Its hierarchy describes relationships, not a separately bootable OS or a network of connected deployments. | Programme architecture in `docs/`; no independent programme app identified. See the Portal and Universe rows for actual interfaces. |
| Portal-OS1 | INTEGRATED | Grouped left navigation, current workspace breadcrumb and main view, actor keyed right BE-MAX rail. Dark blue grey, DM Sans/Manrope, bounded rail widths, focus ring and semantic landmarks; responsive companion and navigation disclosures. [Detailed reference](MAX-SHARED-DESIGN-LANGUAGE.md). | [MainLayout](../../../apps/pages/src/layouts/MainLayout.tsx) under [GovernorLayout](../../../apps/pages/src/layouts/GovernorLayout.tsx); `apps/pages` → `apps/worker`, [`max-portal` Worker](../../../wrangler.toml) with assets and D1; [Package scripts](../../../package.json) also declare the `portal-os1` Pages target. |
| BE-MAX / BEEMAX | INTEGRATED | `/portal/bemax`, `/bemax` and `/beemax` mount [BEEMAXHome](../../../apps/pages/src/pages/BEEMAXHome.tsx) directly. Only `/assistant` redirects to `/portal/bemax`. The console provides actor scoped history, optional static workspace label, evidence/source details, Governor previews, explicit unavailability. `/hud` separately mounts its own companion over the spatial renderer; it is outside the Portal grid. | [BemaxConsole](../../../apps/pages/src/pages/BemaxConsole.tsx), [BemaxHud](../../../apps/pages/src/components/bemax/BemaxHud.tsx), [BemaxSpatialHUD](../../../apps/pages/src/pages/BemaxSpatialHUD.tsx), [console API](../../../apps/worker/src/routes/bemax-console.ts). Python model build/serve in [services/beemax-model](../../../services/beemax-model/README.md), with a separately configured [model adapter](../../../wrangler.beemax-model.toml); no standalone model frontend. |
| ICVS and individual ICVs | INTEGRATED | `/portal/mission-control#icvs`, workflow history and Projects. Governor panels expose declared units, registered capabilities, status, evidence and approval actions. Workspace inherits Portal controls and uses local workflow panels. No independent human-facing shell for an individual ICV was identified. | [Mission Control](../../../apps/pages/src/pages/mission-control/MissionControlPage.tsx), [Worker registry](../../../apps/worker/src/routes/icv-registry.ts), [capability resolver](../../../apps/worker/src/icvs/capability-resolver.ts), [ICVS automation](../../06_ICVS_AUTOMATION.md) and the [project executor Worker config](../../../wrangler.project-icv.toml). |
| MAX-CORE | INTEGRATED | Platform-neutral TS library. Governor’s `/beemax/architect` uses inspection cards, topology and JSON; the kernel, events and replay sections surface unavailable APIs explicitly. No MAX-CORE browser entry or separate UI deployment found. | [MAX-CORE package](../../../max-core/package.json), [Architect](../../../apps/pages/src/pages/Architect.tsx), [gateway binding map](../../../apps/worker/src/gateway.ts), [ScenarioLab](../../../apps/pages/src/components/max-sim/ScenarioLab.tsx). |
| MAX-SPORTS (Portal) | INTEGRATED | `/portal/domains/max-sports` and `/suite/{games,predictions,simulations,accuracy,operations}` beneath that route. Domain filters, score/accuracy displays, replay timeline and studio controls. Landing uses moss/dark green, suite uses cyan active indicators; keyboard controls and explicit simulation labels coexist with canvas/graph interactions. | [MaxSports](../../../apps/pages/src/pages/MaxSports.tsx), [Suite router](../../../apps/pages/src/pages/sports/SportsPortalRouter.tsx), [sports routes](../../../apps/worker/src/routes/sports.ts) and [V2 telemetry](../../../apps/worker/src/routes/sports-v2-telemetry.ts). |
| MAX-GAMES (staff) | INTEGRATED | `/portal/domains/max-games`: moss hero, cards and domain links; ProofWorld has labeled movement controls, 2D map and lazy 3D fallback, explicit fictional content and a BEEMAX guide. At ≤800px hero mark hides and cards stack. | [MaxGames](../../../apps/pages/src/pages/MaxGames.tsx), [ProofWorldPanel](../../../apps/pages/src/components/proof-world/ProofWorldPanel.tsx), [WorldScene](../../../apps/pages/src/components/proof-world/WorldScene.tsx), [Worker world API](../../../apps/worker/src/proof-worlds.ts). MAX-CHESS and Selene are separate experiences below. |
| MAX-MEDIA | INTEGRATED | Governor `/portal/mission-control?domain=max-media#projects` uses project forms and review panels. BE-MAX can draft discovery, require confirmation, and track a conversation-linked project. No separate media editor, publishing shell or independent repo verified. | [Portal command registry](../../../apps/pages/src/bemax/routing/registry.ts), [ProjectPanel](../../../apps/pages/src/pages/mission-control/components/ProjectPanel.tsx), [project tracker](../../../apps/pages/src/components/bemax/BemaxProjectTracker.tsx), [MAX-LAYER](../../../icvs/max-layer.ts). |
| MAX-SIM | INTEGRATED | `/portal/max-sim`: what-if controls, probability meters, recorded branching tree keyed by game. Cards and labels inherit Portal; domain CSS adds outcome badges and the responsive tree. Same local lab is mounted in Sports and in BE-MAX. | [MaxSim](../../../apps/pages/src/pages/MaxSim.tsx), [lab CSS](../../../apps/pages/src/components/max-sim/max-sim.css), [local scenario adapter](../../../apps/pages/src/components/max-sim/scenario-lab.ts), [recorded scenario API](../../../apps/worker/src/max-sim.ts). |
| MAX-MARKETPLACE (staff) | INTEGRATED | `/portal/marketplace`: operations cards, separate owner upload and seller review, storefront link; uses staff role and the Portal companion. | [MarketplaceOperations](../../../apps/pages/src/pages/MarketplaceOperations.tsx) → Portal operations and review APIs in the Portal Worker. |
| MAX-MARKETPLACE (customer) | INTEGRATED | Independent public SPA: discovery, category links, `/product/:slug`, `/creators/:slug`, `/library`, `/downloads`, `/account`, `/sell`, `/hud`, `/art/studio`, `/max-chess`. Moss/glass surfaces, top nav, grid, 3D world with route handoff, skip link, mobile and reduced motion styles. HUD is catalog, links and gallery. | [MarketplaceExperience](../../../apps/marketplace/src/main.tsx), [MarketplaceWorld](../../../apps/marketplace/src/components/MarketplaceWorld.tsx), [UnifiedHUD](../../../apps/marketplace/src/components/UnifiedHUD.tsx), [marketplace Worker and staging config](../../../wrangler.marketplace.toml). The repository also declares a Pages target named `max-games` in [package scripts](../../../package.json). Distinct customer session, payments and download gates. |
| MAX-ARCHITECTURE | PLANNED | [Organizing folders](../../MAX_ECOSYSTEM_OVERVIEW.md) are placeholders; no app or route emerges from them. Existing Architect is a different thing: MAX-CORE and topology inspection in Portal. | `MAX-ARCHITECTURE/`, `PLATFORM/`, `SOVEREIGNTIES/`, `FUTURE/` entries are tracked placeholders at this revision. Relevant code lives in the actual packages and domain surfaces. |
| Institute and USS | INTEGRATED | `/portal/institute`: registry selection, search, record details, lineage/events, versioned actions, provider reviews and simulation replay. Shared Portal forms, cards, loading/error states. Governor-only mutation controls. | [Institute](../../../apps/pages/src/pages/Institute.tsx), [USS API](../../../apps/worker/src/substrate-api.ts), [USS simulation](../../../uss/simulation.ts) and [contract](../../09_USS_INSTITUTE.md). Portal Worker is the shipped source home for this lane. |
| MAX Universe / UNIVERSE-MAX / Digital Twin | INTEGRATED | `/portal/ecosystem`, `/portal/divisions/:id`, `/beemax/universe`, `/portal/twin`, `/portal/products/:id/twin`: division cards and record-backed relationship graph with descriptive node links. The Universe workspace calls out unconfigured integrated state. Portal Spatial HUD has its own canvas, fallback and navigation. | [Ecosystem](../../../apps/pages/src/pages/Ecosystem.tsx), [UniverseMax](../../../apps/pages/src/pages/UniverseMax.tsx), [TwinGraph](../../../apps/pages/src/pages/TwinGraph.tsx), [SpatialHUDPage](../../../apps/pages/src/pages/SpatialHUDPage.tsx) and [universe API](../../../apps/worker/src/universe-api.ts). |
| MAX-CHESS | INTEGRATED | Marketplace `/max-chess` loads local chess, board controls, 3D scene and validation lab. Separate style sheet. No staff identity or Portal companion import at that route. | [MaxChess](../../../apps/marketplace/src/chess/MaxChess.tsx) and [chess CSS](../../../apps/marketplace/src/chess/max-chess.css) consumed by Marketplace. |
| MAX-ART, MAX Apps and Quantum XR | INTEGRATED | Portal division views read the seeded division IDs; customer MAX-ART uses the Marketplace category, gallery and studio. MAX Apps uses the Marketplace category and staff product views; Quantum XR has a division record, not an independently routed XR application. | [Seeded divisions](../../../apps/worker/d1/migrations/0003_command_center.sql), [MAX Apps seed](../../../apps/worker/d1/migrations/0007_universe.sql), [Quantum XR seed](../../../apps/worker/d1/migrations/0006_ecosystem.sql), [division view](../../../apps/pages/src/pages/DivisionCentre.tsx) and [Art Studio](../../../apps/marketplace/src/components/ArtStudio.tsx). |
| SELENE Wanderer | IMPLEMENTED | Flutter/Dart Material 3 story app. One story screen with in-memory choices, restart and web semantics; checked in Android/iOS/web roots. Independent interaction model. | [Entry](../../../apps/selene_wanderer/lib/main.dart), [story](../../../apps/selene_wanderer/lib/story/story.dart), [manifest](../../../apps/selene_wanderer/pubspec.yaml); published app and runtime owner **UNKNOWN**. |
| Customer identity and payment services | INTEGRATED | Headless Cloudflare Workers. Customer account/checkout UI belongs to Marketplace; staff credentials come from Portal. | [Identity](../../../apps/customer-identity/src/index.ts), [payments](../../../apps/customer-payments/src/index.ts), [payment configuration](../../../wrangler.customer-payments.toml) names a test Worker. End-to-end settlement was outside this audit. |

<!-- /coderabbit-ai-generated:v1 -->

### Additional registered names

- **IMPLEMENTED:** [Module index](../../../registries/modules/index.json), [gateway catalog](../../../services/api-gateway/src/modules/catalog.ts), and [frontend registry](../../../apps/pages/src/modules/registry.ts) have distinct roles. The [Modules page](../../../apps/pages/src/pages/Modules.tsx) loads the API catalog into the frontend registry. The static module index includes MAX-COMPUTE, MAX-FINANCE, MAX-GOVERNANCE, MAX-LAW, MAX-PRIVATE, MAX-QUANTUM, MAX-PHYSICS, MAX-REALITY and MAX-VIRTUAL in addition to the main products. The gateway adds MAX-IDENTITY, MAX-MEMORY, MAX-ONTOLOGY, MAX-MATH, MAX-VIEW, MAX-REASONING, MAX-RENDER and MAX-KNOWLEDGE. Those labels are not a service directory; MAX-SPORT/MAX-SPORTS are aliased by the [sports manifest](../../../registries/modules/max-sport.json).
- **INTEGRATED:** Identity/session, governance/approvals, BE-MAX memory/knowledge and the synthetic MAX-VISION replay are slices of other surfaces. Core ontology, identity, provenance, events and simulation are libraries; see the [MAX-CORE exports](../../../max-core/index.ts). The existence of a slice does not establish a separate frontend. MAX-VIEW also names the independent prototypes below.
- **IMPLEMENTED:** [ICV declaration list](../../../registries/icvs/index.json) names executive, research, planning, analysis, writer, review, simulation and governance ICVs. [Research](../../../apps/worker/src/routes/research-runtime.ts), [project orchestration](../../../apps/worker/src/project-orchestration.ts), and the [Sports ICV](../../../apps/worker/src/icvs/sports/SportsICV.ts) have concrete code paths. Treat each declaration, D1 activation state and executor capability as separate evidence; the [capability audit](../audits/ICVS-ICV-CAPABILITY-AUDIT.md) documents the mapping gaps.
- **PLANNED:** [Broader programme tracker](../max-ecosystem-tracker.md) and [constitution](../umbrella-constitution.md) name further domains, including MAX-UNIVERSITY, MAX-MARKETS, MAX-LEARNING, MAX-RESEARCH, MAX-INTERNET and MAX-TELECOMMUNICATIONS. The reviewed trees do not establish standalone deployable applications for those roadmap labels. Standalone repositories for Games, Media, SIM, Marketplace, MAX-CORE, Institute/USS or these future domains are **UNKNOWN**; this audit establishes what is present in `max-portal`.

## Local evidence and limits

- **OPERATIONAL:** Shared cloud Chromium, Vite Portal on localhost:5173 with isolated Wrangler/D1 on 8787: MAX-SIM rendered with three regions and initialized a local conversation. This was not reasoning-provider inference.
- **VERIFIED:** Opening intelligence kept the MAX-SIM URL and draft; returning restored the launcher focus. At 390 CSS pixels the companion opened inline, had no document horizontal overflow, and Escape dismissed it.
- **OPERATIONAL:** Shared cloud Chromium, Marketplace Vite on localhost:5174 with local Worker on 8788: customer HUD and MAX-CHESS routes rendered; the catalog endpoint returned HTTP 200. No purchase, download entitlement or external provider was exercised.
- **VERIFIED:** Marketplace HUD exposes its own labeled shortcuts and no Portal companion. The local route check does not establish an end-to-end storefront release.
- **UNKNOWN:** Published app builds and hosted service availability were not exercised. The WP-UX-004 acceptance evidence is linked [here](../design/WP-UX-004-INTEGRATED-PORTAL.md#verification); it is independent from this audit's smoke check.

See [design language](MAX-SHARED-DESIGN-LANGUAGE.md), [companion matrix](MAX-BEMAX-COMPANION-INTEGRATION-MATRIX.md), [interoperability map](MAX-INTEROPERABILITY-INTERFACE-MAP.md) and [gaps / next package](MAX-CROSS-PROJECT-INTERFACE-GAP-ANALYSIS.md).


<!-- /coderabbit-ai-generated:v1 -->


<!-- /coderabbit-ai-generated:v1 -->
