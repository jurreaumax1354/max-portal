<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-004 · verification and remaining decisions

[Assessment](MAX-COGNITIVE-004-ASSESSMENT.md) · [Recovery and compensation contract](../recovery/MAX-COGNITIVE-004-RECOVERY.md)

December 13, 2026. Dedicated branch `coderabbit/p3-icv-coordination-recovery/52ea7d6a`, remote main `6f02616e8232706e605ed0570e0e2588cca42350` including merge `7ebe74b` and `f33a809151495b437f1c3c596d8d12c60b2ba44b`. Node 24.21.0, locked npm install, Vitest 5.0.5, local D1 migrations through 0052, isolated synthetic services and shared cloud Chromium.

| Check | Observed result and overlap |
| --- | --- |
| `npm test` | 556 Portal/Worker in 91 files, then 66 MAX-CORE in 14. After the final compensation projection check, `npx vitest run` repeated all 556 successfully. Core unchanged. |
| `npx vitest run project-orchestration.spec.ts project-icv-gateway.spec.ts max-layer-discovery.spec.ts research-runtime.spec.ts research-startup.spec.ts factory-recovery.spec.ts tests/icv/lifecycle.spec.ts` | 117 in seven files, **included** in 556. The three project files (46) and the final factory repeat (6) are subsets. Migration rollback and seed checks are in the full suite. |
| `CI= PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" npm run test:e2e` | 33 passed on local Worker and Pages. Browser cases exercise project controls, missing services, mocked MAX-LAYER approvals and continuity. They do not verify receipt recovery; those SQL and factory refinements were verified in Vitest. |
| `npm run typecheck`, `npm run build` | Passed. Worker typecheck repeated after final edits. Build warned about chunk sizes. |
| `npm run openapi:lint`, `npm run openapi:test-rules`, `npm run openapi:runtime` | Passed. Spectral: 15 warnings, zero errors; governance metadata for 91 operations. Project routes are exercised by integration tests. |
| `npx wrangler deploy --dry-run` | Default and `--config` variants for wrangler.project-icv.toml, wrangler.research-source.toml and wrangler.exa-search.toml passed. Default repeated after factory edits. No deployment. |

Initial project run: 37 passed and five expected legacy redispatch assertions failed. Updated fixtures distinguish pre-claim failures from possible effects. A later expanded run found D1’s expression depth limit (35 failed, 78 passed); flattening the receipt comparison fixed it. Final counts above do not add repeated runs.

## What the fixtures establish

- MAX-LAYER discovery → research → structure → narrative → review and separate final approval. Duplicate approvals replay; rejection creates no next stage. The two-unit fixture reads the parent review and result IDs from the child event. Missing or contradictory evidence blocks progress.
- Concurrent claims, stale lease/session replies, suspended units, sibling failure, fresh-session recovery, duplicate keys, owner and role isolation. A rejected result stays immutable; linked rework has a fresh assignment. P2 continuity and repeated measurement retain the prior observations.
- A synthetic gateway operation completed before simulated runner loss. Concurrent recovery made zero new executor calls and restored one draft; changed model failed closed. Ambiguous 503, 202, lost and late replies do not justify a second external effect. Verified factory reversal evidence is checked against the original plan, rejection and workflow. The compensator spy saw zero invocations.

## Decisions still open

Governor and service owner: supply original MAX-LAYER operation identity, effect ledger, duplicate risk, authority, decision owner and closure evidence. Agree on any future read-only status protocol, per-operation compensation approval and verified receipt ingestion; no external retry or reversal authorized. Review existing pending jobs and old worker versions before any rollout. Preserve historical P1 CI failures and absent independent review; P2 hosted CI and independent review remain unverified. Local runs do not settle those records. No hosted inference, provider billing, schedule activation, remote migration, production rollout, capability promotion or adaptation was performed.
