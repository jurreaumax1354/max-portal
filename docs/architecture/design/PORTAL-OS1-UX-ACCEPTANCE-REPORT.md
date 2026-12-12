<!-- coderabbit-ai-generated:v1 -->

# Portal-OS1 UX acceptance report

WP003-UX was developed and verified independently of MAX-002. The package consumes the existing staff identity, Governor, ICV and BEEMAX interfaces.

| Acceptance area | Evidence |
| --- | --- |
| Coherent navigation and route preservation | Eight groups use shared workspace metadata. All 62 JSX route declarations in the entry file were identical to baseline. Browser coverage exercised BEEMAX aliases, MAX-MEDIA filters and anchors, Mission Control, sports, games, simulations, Marketplace handoff and workflow detail. |
| Persistent companion | One member-scoped HUD instance in the Portal shell. Browser tests confirm the same conversation ID, response log and draft after route changes, collapse, and full workspace navigation. A workspace label is sent only when enabled. |
| Shared layout and visual system | Common chrome, panels, forms, focus, status and tables use the Portal stylesheet. Dashboard recorded data appears first. Spatial HUD, Digital Twin, MAX-SPORTS suite, MAX-GAMES and scenario renderers retain their specialized content and controls. |
| Accurate status | Removed illustrative node indicators and unconditional live overview badge. Operational responses distinguish a proposal, user confirmation and returned workflow/tool state. Local provider health and ICV/provenance unavailability are reported from existing APIs. |
| Governor and identity | The browser Governor workflow verified a preview does not create a project before explicit confirmation. The approved create command returns a queued state. MAX-MEDIA discovery exercised explicit Governor approvals. A built bundle signed in as a local Read Only staff identity, hid Governor and write controls and denied a direct Mission Control visit. The repository RBAC tests also passed. |
| Responsive and accessible controls | Tested at 1440 × 1000 and 390 × 844 in cloud Chromium. Verified skip link, focus entering the inline companion, Escape and focus restoration, and zero horizontal document overflow in the mobile case. The expanded companion sits above the main workspace without overlaying it. |
| Loading and empty states | Existing Mission Control timeout/retry browser test passed. The companion shows separate loading/error/history and no-project states. |
| Deliverables | This report, the [audit](PORTAL-OS1-DESIGN-AUDIT.md), [navigation map](MAX-UX-INFORMATION-ARCHITECTURE.md), [companion spec](BEMAX-COMPANION-DESIGN-SPEC.md) and [design system](PORTAL-OS1-DESIGN-SYSTEM.md). |

## Visual evidence

Captured through the task Preview against an isolated local Worker/D1. These images show local records and application states; they do not establish production service health.

| Surface | Before | After |
| --- | --- | --- |
| Dashboard at 1440 × 1000 | [Telemetry first and flat rail](evidence/before-dashboard.png) | [Recorded overview and persistent companion](evidence/after-dashboard.png) |
| Full BE-MAX at 1440 × 1000 | [Separate console rail and HUD](evidence/before-beemax.png) | [Shared navigation, operations and intelligence workspace](evidence/after-beemax.png) |
| Companion at 390 × 844 | — | [Inline presentation](evidence/after-mobile.png) |

## Checks and limits

- Workspace typecheck, production Pages and Marketplace builds, and the full Vitest suites (494 Portal/Worker and 66 MAX-CORE tests) passed. OpenAPI lint, RBAC rules, runtime validation, and Wrangler dry runs passed. OpenAPI lint reported existing unused-component warnings; the builds reported large chunks.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9d2665736c43f74511fa80d4287b7b997c763a80f9251d5cf4b548f5345fa2eb -->

- All 28 Playwright cases passed across the Preview runs. The first suite exposed two selectors and a viewport assertion that were corrected. The second full pass had 26 passes and two timeouts while old browser tabs were still active. Both timed-out cases passed after closing test tabs, along with both Governor command and both companion cases.

<!-- /coderabbit-ai-generated:v1 -->
- Browser chat tests use explicit synthetic response fixtures. This validates the frontend behavior and API contract path without asserting live inference, production service readiness, or production permissions. Spatial rendering and every specialized page's full visual/accessibility surface were not separately audited.
- Local CodeRabbit review was blocked by task review settings. The repository has automatic CodeRabbit review enabled for regular PRs. Merge remains gated on PR checks and design acceptance.
