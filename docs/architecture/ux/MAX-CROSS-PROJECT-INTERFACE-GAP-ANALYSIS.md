<!-- coderabbit-ai-generated:v1 -->

# MAX cross-project interface gap analysis

Scope: `jurreaumax1354/max-portal`. The [inventory](MAX-ECOSYSTEM-INTERFACE-INVENTORY.md) establishes the reference tree. The [design comparison](MAX-SHARED-DESIGN-LANGUAGE.md), [companion matrix](MAX-BEMAX-COMPANION-INTEGRATION-MATRIX.md) and [interoperability map](MAX-INTEROPERABILITY-INTERFACE-MAP.md) supply the evidence behind these priorities.

| Priority | Class | Gap observed | Proposed action and owner |
| --- | --- | --- | --- |
| P0 | INTEGRATED | [Portal workspace context](../../../apps/pages/src/routes/workspace-context.ts) uses local aliases and an explicit project publisher for Mission Control. Sports game, USS record and graph selection have no equivalent host projection. Selected record display is not model context or authority. | Portal + domain owners: ratify versioned context, minimal optional references, stale/unknown behavior, explicit sharing and conformance fixtures. Start with the existing MAX-MEDIA and MAX-SIM patterns in staff Portal. |
| P0 | IMPLEMENTED | Module index, [service catalog](../../../services/api-gateway/src/modules/catalog.ts), ICV/D1 state and route metadata have different meanings. Labels (including MAX-SPORT/MAX-SPORTS and MAX-CORE/Architect) can be mistaken for deployed capabilities. | Governance and service owners: map aliases, namespaces and evidence-source labels. Treat manifest, registered, configured, sampled and verified as distinct; retain server permission checks. |
| P0 | INTEGRATED | [BE-MAX commands](../../../apps/worker/src/routes/bemax-commands.ts), [project execution](../../../apps/worker/src/project-orchestration.ts) and [USS actions](../../../apps/worker/src/substrate-api.ts) have their own scopes. Marketplace has separate identity and permissions. | Worker/ICVS/Marketplace owners: publish minimal read/preview/execute behavior and evidence receipts independently. Keep staff tokens, cookies and data out of cross-origin UI composition. |
| P1 | IMPLEMENTED | [Portal stylesheet](../../../apps/pages/src/styles/portal-shell.css) is scoped, and specialized sports, games, spatial and storefront palettes do not consume a portable token schema. [Flutter](../../../apps/selene_wanderer/lib/main.dart) is another toolchain. | Design + owning apps: agree on semantic roles and controls, publish machine-readable tokens and example host bindings. Keep project palettes and domain layouts. |
| P1 | INTEGRATED | [Spatial HUD](../../../apps/pages/src/pages/BemaxSpatialHUD.tsx) has separate mount and no shell context while restoring stored conversation state. [Storefront HUD](../../../apps/marketplace/src/components/UnifiedHUD.tsx) is a different product surface with a live-overview label alongside catalog reads. | Spatial and Marketplace owners: use descriptive surface names and status provenance. Define any future spatial context scope. Keep the public HUD independent; do not introduce a staff companion there by default. |
| P1 | UNKNOWN | Ecosystem-wide accessibility, data freshness and provider availability are not established by the scoped Portal check. Canvas, graph, motion and card-heavy domain cases need their own acceptance evidence. | Each host owns keyboard, focus, contrast, responsive overflow and text/2D alternative checks. Match data states with documented expiry and source metadata. |
| P2 | PLANNED | General project-wide evaluation, cross-service knowledge, per-project capability discovery and unified state remain targets. | BE-MAX, Institute and MAX-CORE owners: agree on authorized read and provenance receipts before proposing shared computation or event delivery. |
| P2 | PLANNED | MAX-ARCHITECTURE and additional [registered names](MAX-ECOSYSTEM-INTERFACE-INVENTORY.md#additional-registered-names) lack standalone UI evidence in this repository. | Product owners: nominate a real host and authoritative service contract only when a project requires one. Mark external or unverified implementation **UNKNOWN**. |

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:71aaff34f59378a5c5ba727c21f59b2fa2bf0618a0ebcf7d54cff216ea129a68 -->

## MAX-UX-002 disposition · 12 December 2026

| UX-001 gap | Completed in the Portal pilot | Outstanding owner decision |
| --- | --- | --- |
| P0 context | [Context 1.0](MAX-WORKSPACE-CONTEXT-CONTRACT.md) extends the resolver and project publisher. MAX-MEDIA module matching, expiry and MAX-SIM isolation are tested. | Sports, USS and graph owners must define any object projections. |
| P0 capability and authority | [Presentation states and evidence](MAX-CAPABILITY-EVIDENCE-INTERFACE.md) map existing services. | No common runtime discovery, cross-project execution, provenance exchange or authority was added. |
| P1 design, HUD, accessibility | [Portable roles](MAX-PORTABLE-DESIGN-CONTRACT.md) feed staff CSS. [Ownership](MAX-SHARED-COMPONENT-OWNERSHIP.md) preserves separate HUDs. | Each adopting host owns its visual and accessibility tests. Dart is illustrative. |
| P2 ecosystem | Scope remains this repository. | Evaluation, external applications and shared knowledge remain outside this pilot. |

The Governor directed implementation to proceed with residual Phase 0 evidence gaps. Historical failed checks, missing formal review and unverified deployment authorization remain recorded. This direction authorizes no deployment.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:622cd0e4646ec61f7ba8474ee0ea3dc6ac63e11d027727ca8665bcf963cbc3af -->

The [integration assessment](MAX-CROSS-PROJECT-INTEGRATION-ASSESSMENT.md) tracks PR #25 findings, verified corrections and remaining owner decisions.

## Original UX-001 brief: MAX-ECOSYSTEM-UX-002


<!-- /coderabbit-ai-generated:v1 -->


<!-- /coderabbit-ai-generated:v1 -->

**PLANNED — Shared MAX Design Foundation and Governed Interface Integration.** This is the prepared implementation brief, subject to separate approval.

1. **Portable design contract.** Specify semantic tokens and interaction primitives, a CSS reference export and a framework-neutral schema. Validate consumer independence by generating a small Dart theme mapping example without changing SELENE gameplay. Start with Portal shared controls; leave Marketplace and specialized renderers under their owners.
2. **Staff context pilot.** Define a namespaced workspace ID, optional typed object reference, label, source, and freshness. Document permission and consent separately from context. Pilot Portal’s MAX-MEDIA project publisher and MAX-SIM workspace identity first; use fixture and backward-compatibility tests for aliases, chat payloads and role visibility.
3. **Capability and evidence brief.** Define the read, preview, confirm, receipt and unavailable states with Worker/ICVS owners. Require an explicit service and authority check for any execution. Any new backend/API, storage, deployment or cross-origin integration gets separate review before implementation.
4. **Acceptance dossier.** Record package versions, import direction, documented project exceptions, keyboard and responsive evidence, contrast, typed contract tests, unchanged staff/customer isolation, and behavior when capability/evidence is absent. No shared runtime or circular app imports. Require the Governor’s approval for consequential actions.

**Exit criteria:** Two staff host contexts can be verified with the existing permission boundary; portable tokens and primitives have a versioning and accessibility plan; useful domain interactions remain independent; no hosted activation or new execution authority is needed for the pilot. Any work beyond that pilot is a later scoped decision.
