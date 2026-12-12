<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8b1bbacbe5dc60e69d80e4c4c586662998d924a5776ca9e984d649687160cb38 -->

# MAX BE-MAX companion integration matrix

Scope: `jurreaumax1354/max-portal` at the [audited revision](MAX-ECOSYSTEM-INTERFACE-INVENTORY.md). A companion requires a reachable mounted surface. A link, label or file with no route consumer does not qualify. Each row classifies the evidence described.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3bcb202a2bd99f46b1ac67cc7e088c4b1692caff57a7f03f363b86bceed5b9dc -->

| Surface | Class | Mount, context and continuity | Evidence, capability and decisions |
| --- | --- | --- | --- |
| Portal and BE-MAX console | INTEGRATED | [MainLayout](../../../apps/pages/src/layouts/MainLayout.tsx) mounts one actor keyed [HUD](../../../apps/pages/src/components/bemax/BemaxHud.tsx); conversation/draft survive shell navigation and in-place expansion. Direct aliases open the console. Role and route are display context; only the static workspace label can be opted into chat. | [Response panel](../../../apps/pages/src/components/bemax/BemaxResponsePanel.tsx) renders returned sources and memory. [Operations](../../../apps/pages/src/components/bemax/BemaxOperations.tsx) reports provider/runtime/provenance/ICV results. [Governor commands](../../../apps/pages/src/components/bemax/BemaxCommandOperations.tsx) use previews and confirmation. |
| MAX / UMBRELLA and MAX-ARCHITECTURE | PLANNED | Programme and organizing directories have no distinct companion host. | [Architecture authority](../../PORTAL_OS1_ARCHITECTURE_AUTHORITY.md) and [organizing map](../../MAX_ECOSYSTEM_OVERVIEW.md) establish direction. |
| ICVS and individual ICVs | INTEGRATED | Governor Mission Control uses the shell HUD; workflow history shows the route reference. No per-ICV companion. | Registry fallback, workflow history and Governor command paths. Explicit research execution is distinct from previewed creation; demonstrations are labeled. The [Worker](../../../apps/worker/src/routes/research-runtime.ts) owns permissions and execution. |
| MAX-CORE / Architect | INTEGRATED | Guarded Architect uses the shell HUD with the declared core project label. The library has no human companion. | [Architect](../../../apps/pages/src/pages/Architect.tsx) requests kernel, messages, events and verification endpoints. [Worker wiring](../../../apps/worker/src/gateway.ts) binds topology; it does not supply generic kernel/provenance services. |
| MAX-SPORTS | INTEGRATED | Portal HUD on landing and suite with display label; selected game is not sent as chat context. | Explicit sports proposals and Governor execution, game form and recorded scenario lookup through [tool responses](../../../apps/pages/src/bemax/routing/sports-response.ts) and [command endpoints](../../../apps/worker/src/routes/bemax-commands.ts). Sports charts are not ingested. |
| MAX-GAMES staff and ProofWorld | INTEGRATED | Shell provides MAX-GAMES label. The separately invoked [world guide](../../../apps/pages/src/components/proof-world/ProofWorldPanel.tsx) has no demonstrated link to shell conversation. | Guide response reports world version. [World Worker](../../../apps/worker/src/proof-worlds.ts) scopes records to owner and controls writes. |
| MAX-MEDIA | INTEGRATED | Filtered Mission Control and [project publisher](../../../apps/pages/src/pages/mission-control/components/ProjectPanel.tsx) provide loaded project context. [Tracker](../../../apps/pages/src/components/bemax/BemaxProjectTracker.tsx) uses the active conversation and Governor records. | Governor confirms discovery creation and reviews work before dependent execution. Evidence comes from returned project/workflow states. |
| MAX-SIM | INTEGRATED | Shell retains active label and workspace during expansion. HUD separately mounts the [ScenarioLab](../../../apps/pages/src/components/max-sim/ScenarioLab.tsx). | The local lab compares example inputs through MAX-CORE. The recorded lookup [can return HTTP 200 with no run](../../../apps/worker/src/max-sim.ts); [BemaxToolPanel](../../../apps/pages/src/components/bemax/BemaxToolPanel.tsx) reports a successful tool call as “Latest recorded scenario loaded” without displaying the payload. That message does not establish that a scenario exists or was verified. |
| Marketplace operations | INTEGRATED | Staff Portal HUD and expansion; customer account data is outside scope of that HUD. | [Operations](../../../apps/pages/src/pages/MarketplaceOperations.tsx) upload/review controls belong to the staff page; storefront link is navigation. |
| Customer Marketplace, MAX-CHESS and Art Studio | IMPLEMENTED | [UnifiedHUD](../../../apps/marketplace/src/components/UnifiedHUD.tsx) reads catalog and shows shortcuts and gallery. [Marketplace entry](../../../apps/marketplace/src/main.tsx) mounts no Portal companion, carries no shared conversation/context, and has no intelligence expansion. | Customer session and entitlements are separate. The BE-MAX branded [sports telemetry component](../../../apps/marketplace/src/components/SportsTelemetryPreviewCard.tsx) has no import consumer in the tracked Marketplace source. Its presence does not establish a mounted surface. |
| Institute/USS, Universe and Digital Twin | INTEGRATED | Shell workspace or route reference. No selected Institute record or graph node is published as the active project. | USS review/history and topology remain domain page capabilities. Expansion offers existing evidence panels and links; no unified project evidence query. |
| Portal Spatial HUD | INTEGRATED | [Own mounted HUD](../../../apps/pages/src/pages/BemaxSpatialHUD.tsx) under staff authentication. Same actor-scoped conversation selection, draft keys and saved history restore on remount. No `portalContext` or in-place console expansion, and no continuity guarantee for transient previews. | Shares HUD command code, keeps distinct WebGL/canvas environment and controls. |
| SELENE Wanderer | IMPLEMENTED | [Flutter story](../../../apps/selene_wanderer/lib/main.dart) has no companion, shared session, context or governed API consumer. | Local progression is independent. |
| Additional registered identifiers | UNKNOWN | A declaration or target name cannot establish a companion host. | See [registered names](MAX-ECOSYSTEM-INTERFACE-INVENTORY.md#additional-registered-names). |

<!-- /coderabbit-ai-generated:v1 -->

**VERIFIED locally:** Desktop expansion preserved context and draft; return restored focus, mobile Escape dismissed the inline companion, and the customer HUD contained no Portal companion. See [local observations](MAX-ECOSYSTEM-INTERFACE-INVENTORY.md#local-evidence-and-limits). [WP-UX-004 verification](../design/WP-UX-004-INTEGRATED-PORTAL.md#verification) separately covers navigation, selected project, conversation context and Read Only restrictions. No hosted inference or cross-origin companion was tested.


<!-- /coderabbit-ai-generated:v1 -->
