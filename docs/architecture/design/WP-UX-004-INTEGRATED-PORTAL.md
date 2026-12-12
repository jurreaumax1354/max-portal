<!-- coderabbit-ai-generated:v1 -->

# WP-UX-004 · Integrated Portal-OS1 and BE-MAX

Baseline: `fc96fb4815403830d1c3d804171fa57a50a384b2`, the merge of PR #19 into `main`. This package builds on the WP003-UX [audit](PORTAL-OS1-DESIGN-AUDIT.md), [information architecture](MAX-UX-INFORMATION-ARCHITECTURE.md), [design system](PORTAL-OS1-DESIGN-SYSTEM.md), [companion specification](BEMAX-COMPANION-DESIGN-SPEC.md) and [acceptance report](PORTAL-OS1-UX-ACCEPTANCE-REPORT.md).

## Interaction and boundaries

| Region | Responsibility |
| --- | --- |
| MAX navigation | One staff navigation groups the ecosystem, intelligence, Governor oversight, approvals, projects, applications, core capabilities, products, insights and runtime. ICVS and Projects land at the existing Mission Control sections. MAX-CORE Architect points to the existing guarded Architect. |
| Active workspace | Shared breadcrumb and colour, type, spacing, surface, control and focus tokens establish a common frame. Domain views still own their layouts and data. |
| BE-MAX | One actor-scoped HUD follows navigation inside the Portal shell. Open intelligence workspace widens the HUD and reveals the console without changing the URL or unmounting the active page. Return restores the workspace and launcher focus. The BE-MAX routes continue to open the same console directly. |

The matched route supplies a workspace key and a known MAX domain where applicable. Mission Control can publish the project record it already loaded under Governor authorization. A recognized deep-link ID is displayed as a URL reference until a record is available. Context details show role, route pattern and the applicable reference. The context is for display: the existing opt-in still sends only the static workspace label in the existing chat message. IDs, project names, role, URL inputs and page data stay in the shell. The Worker remains authoritative for reads, commands, previews and confirmation.

The expanded console puts research, workflows, recommendations, evaluation links and approvals next to the existing conversation, provider, provenance, ICV and runtime reads. Project-wide evaluation is explicitly unavailable. Individual ICV states come from runtime or the declared registry; the registry fallback does not imply live execution. Provider availability comes from its health endpoint. Governor command previews and confirmation remain in the existing controls.

## Screen sizes and specialised workspaces

From 1120 CSS pixels the companion defaults to a right rail. At smaller widths it opens inline with bounded scrolling. Navigation becomes a disclosure below 960 CSS pixels. Escape dismisses the companion or returns from expansion when focus is inside the companion. The skip link moves focus to the main landmark. The centre reflows according to its available width. These adjustments replace WP003's 1200px companion and 760px navigation thresholds.

Digital Twin, Sports and its suite, Games, MAX-SIM, Marketplace operations and Governor workspaces use the staff shell. The immersive Portal Spatial HUD remains a separate surface with its own companion overlay and existing conversation restoration. The customer Marketplace keeps its own routes, UI and authentication.

## Contracts for future work

| Gap | Proposed owner and required contract |
| --- | --- |
| Project-aware retrieval across applications | Portal/Worker identity and project owners: return a role-scoped workspace/object lookup with stable identifiers, permitted fields and explicit consent/audit for model use. Keep authorization on the Worker. |
| Project-level evaluation, governed learning and evidence | BE-MAX and ICVS owners: expose authorized, versioned read models for proposals, signed evidence and verification outcomes; the Governor keeps consequential decisions. |
| Provider and runtime verification | Reasoning/search, ICV runtime and MAX-CORE owners: confirm integrations in an approved environment before relying on hosted inference, unified evidence or live status. Local synthetic responses cover the frontend paths only. |

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3d23267a3987b8114c3c07857f2cff188d87057a6ede99ddcac4e5f832173fa2 -->

## Visual evidence

Cloud Chromium against the local Portal Worker and D1. MAX-SIM uses its built-in example model. The intelligence screenshot illustrates reported local provider and runtime states.

| View | Capture |
| --- | --- |
| Desktop, 1440 × 1000 | [Three regions](evidence/wp-ux-004/desktop.png) |
| Narrow desktop, 1120 × 900 | [Three regions at the breakpoint](evidence/wp-ux-004/narrow-desktop.png) |
| Mobile, 390 × 844 | [Inline companion](evidence/wp-ux-004/mobile.png) |
| Expanded intelligence, 1440 × 1000 | [MAX-SIM context retained](evidence/wp-ux-004/intelligence.png) |

## Verification

- Native route declarations are unchanged (62). Cloud Chromium covered the existing Portal journeys, including sports, games, simulations, staff Marketplace navigation, Mission Control, notes and Governor previews. All 30 distinct Playwright cases passed across the full run and the focused rerun. The full run's only failure compared scroll width with the nominal viewport width; the focused rerun checked document overflow against client width, including the OS scrollbar.
- Unit/integration: 507 Portal and Worker tests, 66 MAX-CORE tests and 23 customer Marketplace tests passed. Workspace typechecking and production Portal/Marketplace builds passed. OpenAPI lint, runtime schema validation, RBAC rules and four Worker dry runs passed. Existing OpenAPI warnings and large bundle warnings remain.
- Cloud Chromium: desktop companion, expanded intelligence, 820px tablet and 390px mobile showed zero axe-core violations on the checked surface. A separate audit after scrolling the clipped desktop tools into view also passed. Keyboard checks cover skip-to-main, navigation disclosure, focus when opening/expanding the companion, Escape, restore focus and layout without horizontal page overflow.
- The production bundle signed in with the isolated local Read Only identity, denied a direct Mission Control visit, hid Governor navigation and write controls in expansion, and signed out. The local Worker used its existing bootstrap fallback; JWT lifecycle checks were covered by integration tests.
- Local CodeRabbit CLI review was unavailable under the task review setting. The repository config requests automatic CodeRabbit review on non-draft PRs. Hosted inference, live ICV runtime and live provenance were unavailable in the local environment and were not exercised against hosted services.


<!-- /coderabbit-ai-generated:v1 -->
