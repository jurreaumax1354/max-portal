<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8c50068d26db1a7a66b5100f5e202640e18faf304374dee1c46d5712d92c907d -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c9cb8c1f35abc026b5aa61bac9f28a2398b2793df9855a0cc35c48fd0f0a674b -->

# MAX-UX-002 integration verification

<!-- /coderabbit-ai-generated:v1 -->

## INTEGRATION-002 verification · 12 December 2026

Branch `feature/max-ux-002-integration-002` from `58cc2b4891588d26a8c8b327aa160123fc90b7c0`; code and fixtures `3f65db2ba7dd88e35e789962a68910a402a9ea9a`. [Gap register](MAX-CROSS-PROJECT-INTEGRATION-ASSESSMENT.md) · [ownership and permissions](MAX-CAPABILITY-INTEGRATION-MATRIX.md) · [execution and recovery](MAX-EVIDENCE-AND-PROVENANCE-TRACEABILITY.md) · [HUD presentation](MAX-BEMAX-CONTEXT-INTEGRATION.md).

Repository root, Node 24.21.0, npm 11.19.0. Same lockfile as #26. Local only.

| Check | Observed result and limits |
| --- | --- |
| `npm test` | 540 passed across 91 Portal/Worker suite files; 66 MAX-CORE passed. Includes `tests/unit/capability-resolver.spec.ts`, `tests/integration/max-layer-discovery.spec.ts`, `tests/integration/project-orchestration.spec.ts` and `tests/integration/project-icv-gateway.spec.ts`: target eligibility, owner isolation, approved handoff, rejection, lease/replay and uncertain outcomes with isolated fixtures. Remote bindings disabled in Vitest. |
| `npx --no-install vitest run apps/worker/test/max-sim-route.test.ts` | 8 passed, overlapping the suite. Configured Operator denial, direct/tool parity for pending, failed, rootless and populated runs, malformed tree rejection on direct read. |
| `npm run typecheck` and `npm run build` | Five workspace typechecks passed. Portal and Marketplace production builds passed with chunk size warnings. Existing OpenAPI lint and RBAC rule passes reused: specifications, Worker runtime, rules and dependencies unchanged. |
| `CI= PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" npm run test:e2e -- tests/playwright/bemax-simulation.spec.ts tests/playwright/bemax-project-tracker.spec.ts tests/playwright/max-sim-scenario.spec.ts tests/playwright/portal-shell.spec.ts` | 9 passed on shared Chromium, local Vite/Wrangler development identity. Actual empty lookup from HUD through Worker to local D1. Intercepted responses for rootless, populated and mismatched games; synthetic media create/start, recovery IDs in both views, saved result, blocked research and explicit approvals. Also local comparison, continuity, revocation and responsive checks. |

Existing `apps/pages/src/api/projects.ts` now types the already returned optional correlation ID. No wire change. Exact inventory: `git diff --name-status 58cc2b4891588d26a8c8b327aa160123fc90b7c0 HEAD` on this branch. Independent review and new PR checks remain pending. No hosted provider, simulation, deployment, original-project retry or schedule activation.

## Historical INTEGRATION-001 results

<!-- /coderabbit-ai-generated:v1 -->

Base: `70ac0582ed3495b774f9c4ffc5c8ae40ec4009ab` (PR #25). Local feature branch: `feature/max-ux-002-capability-evidence`. See [review reconciliation and gap register](MAX-CROSS-PROJECT-INTEGRATION-ASSESSMENT.md), [request/response and authority matrix](MAX-CAPABILITY-INTEGRATION-MATRIX.md), and [evidence trace](MAX-EVIDENCE-AND-PROVENANCE-TRACEABILITY.md).

## Checks

Run from repository root with Node 24.21.0, npm 11.19.0, Vite 8.3.5 and Wrangler 4.152.0 using the existing lockfile. Browser used shared cloud Chromium with local Vite and Wrangler using existing local D1. Application APIs in focused browser fixtures supply synthetic project data, chat responses and provider/ICV observations. No remote migration or provider inference was run.

| Command | Result |
| --- | --- |
| `npm test` | 538 Portal/Worker and 66 MAX-CORE tests passed. Includes submit-time freshness at the exact deadline without a rerender, local MAX-LAYER project evidence, identical actor mismatch 404, pending and rootless MAX-SIM fixtures, tool response parity, invalid-tree rejection, command fences, replay and research recovery. Wrangler emits its existing AI binding warning; checks use synthetic/isolated routes. |
| `npm run typecheck` | All five workspaces passed. |
| `npm run build` | Portal and Marketplace production builds passed. Existing large bundle warnings. |
| `CI= PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" npm run test:e2e -- tests/playwright/portal-shell.spec.ts tests/playwright/bemax-simulation.spec.ts tests/playwright/max-sim-scenario.spec.ts tests/playwright/bemax-governor-commands.spec.ts` | 9 passed. Includes proof that a retained opt-in can be revoked during an unavailable actor-scoped read and remains revoked after retry, conversation continuity, recorded scenario viewer, explicit command confirmation, mobile keyboard and focus. |
| `CI= PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" npm run test:e2e -- tests/playwright/bemax-hud.spec.ts` | 3 passed. Includes provider status refresh failure and administrative ICV fallback in expanded BE-MAX. |
| `git diff --check origin/main` and task-local `python3 /tmp/max-integration-verify.py` | Clean diff; changed Markdown relative link/anchor targets and path scope passed. No production Worker code, permission, platform or dependency files changed. |
| `node --test apps/pages/src/styles/max-tokens.test.mjs`, `npm run openapi:lint`, `npm run openapi:test-rules` | Prior equivalent checks reused. The token and breakpoint inputs, OpenAPI, rules and Worker source are unchanged. |

The cloud browser lacks WebGL for the unrelated Portal scene; browser evidence covers the tested shell and DOM panels, not hardware rendering. Stored records and synthetic receipts prove the specific local checks only. Hosted capabilities, freshness and deployment authority remain outside this verification. Independent review and CI for the new PR are pending at report creation.

## Source and test changes

- `apps/pages/src/routes/workspace-context.ts`, `apps/pages/src/components/bemax/BemaxHud.tsx` and `apps/pages/src/api/__tests__/workspace-context.test.ts`: revocable consent and submission-time freshness in the existing contract.
- `apps/pages/src/components/bemax/BemaxOperations.tsx` and `apps/pages/src/pages/Modules.tsx`: provider read failure, ICV registration and declared module language.
- `apps/worker/test/max-sim-route.test.ts`, `tests/playwright/portal-shell.spec.ts` and `tests/playwright/bemax-hud.spec.ts`: verify existing read paths and UI behavior with bounded fixtures.
- Five new reports and five amended UX documents under `docs/architecture/ux/`. Use `git diff --name-only 70ac0582ed3495b774f9c4ffc5c8ae40ec4009ab HEAD` for the exact inventory.
