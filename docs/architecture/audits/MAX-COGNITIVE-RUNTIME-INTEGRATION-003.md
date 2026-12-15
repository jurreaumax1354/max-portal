<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-RUNTIME-INTEGRATION-003 · Nonproduction readiness

15 December 2026 UTC · **Local preparation verified. External connection on hold.**

[Contract](MAX-COGNITIVE-RUNTIME-INTEGRATION-003-HOST-CONTRACT.md) · [Diagnostics and 18 scenarios](MAX-COGNITIVE-RUNTIME-INTEGRATION-003-PREFLIGHT.md) · [Appointments](MAX-COGNITIVE-RUNTIME-INTEGRATION-003-APPOINTMENT-PACKET.md) · [Activation](MAX-COGNITIVE-RUNTIME-INTEGRATION-003-ACTIVATION-PROTOCOL.md) · [Cumulative P4 dossier](MAX-COGNITIVE-RECONCILE-001-P4-REVIEW-DOSSIER.md)

## Reconciliation

Clean `coderabbit/max-cognitive-repository-audit/c6b60741` at `592b31139693ba12e0ba0fee1ef76b257e23ea38` (tree `dc52df3c0db395fec88fcf876dc0e46df67357d7`), parent `8c8897d36ac2a40a686b3408de1533e51dd21bd5` (tree `b15c69a5e854c28910c79976cfc42a192d5bdd0a`). Before edits, `git bundle verify` confirmed the 002 bundle tip and prerequisite `3784164554616274d9e47b261a1cb6c79c74f25a`; SHA-256 `ed05f31a92ad04069b7f1c0f54896c03b37d718d37a201e93c0d2d95882c79a6`. Applying the 002 patch (`3a29c6a68fbdbd9b0a953f78c583ea652424a6fd0439aac0f5da42e02a48d16b`) to a temporary index at `52b6cc0f3c4394a2a9fd07853208e4d59d24474d` reproduced `850f26ba058ffb2eb8f191a32c7bfa66e7840768` exactly.

`git fetch origin main` and `git ls-remote origin refs/heads/main` returned `9247fac11bf12e51ac512bae3bd4a2476a0bc40a` (M). #59 changed chess, Vite and dependencies; #60 incorporated the 37841645 custody work. Subsequent uploads include a nested `MAX-COGNITIVE-REPOSITORY-CHANGES/changed-files` copy, not active 002 source. Common ancestor with local 002 is 37841645. `git merge-tree --write-tree M 592b3113` produced `18fc9f572c6a57026034b8a7c3dff0d8ddf3454a` without conflicts: five active 002 source/test changes and four reports relative to M. No archive copy was installed, no branch merged.

003 implementation **`82dd984258ad6e2db8ae791254cec8ae91229096`**, tree `add1df87180d2d940bf8a71c6dba4115a0af907e`. Tested combined tree **`67945d3f25f92365f8ac53cf8379a7b32024e48f`** from `git merge-tree --write-tree M 82dd9842`. All 1,846 tracked blobs matched the isolated test directory. Documentation follows separately. Reproduce by substituting the full M hash above, archiving the returned tree to an empty directory and running the commands below. Do not test the nested upload as an application. No publication or remote change.

## Implementation versus readiness

| Capability | Source and local evidence | External / witnessed status |
|---|---|---|
| Read diagnostics | `apps/pages/src/api/runtime-readiness.ts` and `components/bemax/BemaxOperations.tsx` under the same src directory. Fixed messages for denied/failed reads, scope and ordered history checks. Existing BE-MAX, Architect and Universe views share the panel. | Ordinary gateway unbound. Local issuer fixtures cover higher verdicts; no trusted external evidence issuer, credentials, role appointments or witness. |
| Governed operation | `apps/worker/test/gateway.test.ts` uses the signed local Governor, actual Worker start, private executor handler and D1 ledger with synthetic provider. A completed draft remains under review. Missing recorder history blocks save. | No external provider or automatic executor-to-recorder connection established. Host must supply this existing composition. |
| Stopped verification | Local D1 sync, independently computed draft length and step identity, fresh factories and stores twice, denied start, unchanged ledger snapshots and one dispatch. Changed role invalidates handles and restart. Storage failure prevents replay. | Process replacement simulated. Operational cold restart, durability, independent custody and external effects still require a witnessed trial. |

## Reproduction ledger

Ubuntu 26.04, Node 24.21.0, npm 11.19.0; integrated lockfile, `npm ci --no-audit --no-fund`. Local Cloudflare pool, remote bindings disabled in Vitest. The tool warns AI bindings can access remote resources; these execution fixtures inject local inference. No live inference or host trial. Each successful test row has zero failures and skips.

| Command | Result |
|---|---|
| `node_modules/.bin/vitest run apps/worker/test/gateway.test.ts apps/pages/src/api/__tests__/runtime-readiness.test.ts apps/worker/test/max-core-storage.test.ts tests/integration/project-icv-gateway.spec.ts tests/integration/project-orchestration.spec.ts apps/worker/test/bemax-turn-integrity.test.ts --maxWorkers=2` | 83 passed, 6 files. Gateway-only 21 included. |
| `npm run test -w max-core` | 68 passed, 14 files |
| `npm run typecheck` | 5/5 workspaces passed |
| `npm run build` and `npm run build -w max-core` | Portal, Marketplace and MAX-CORE passed; no chunk warning observed |
| `npm run openapi:test-rules` | Spectral negative RBAC checks passed |
| `npm run dev:pages` then `PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" npm run test:e2e -- tests/playwright/bemax-hud.spec.ts tests/playwright/portal-shell.spec.ts tests/playwright/project-orchestration.spec.ts` | 14 passed on shared Preview Chromium with local Worker and intercepted reads |

Initial gateway-only run 17 passed, four later cases failed from leaked fixture role; cleanup restored isolation. First browser attempt failed before tests because Wrangler requires `apps/pages/dist`; build first. No full-root or hosted CI claim. Test totals describe the combined snapshot, not untouched main or the divergent branch alone.

## Custody and decision

The original task delivery still ends at PR #50; `git ls-remote` on `coderabbit/p4-closure-p5-readiness/5a3c0fec` confirmed `7a15b18acc9b3137b81965e05b37382e4aa63a51`. No matching FULL-BUILD-003/004/005 files in M or staged inputs/outputs. `GIT_NO_LAZY_FETCH=1 git cat-file --batch-check` still reports both recorded commit/tree pairs missing. No verified 005 identity. Retain the [custody request and comparison matrix](MAX-COGNITIVE-RECONCILE-002-HISTORICAL-RECOVERY.md); require original custodian exports, hash and compare in isolation. This is new work. P4 unaccepted; P5 and P7 gated.

Recovery outputs use this report's stem. `.bundle` and `.patch` are incremental from 592b3113. `-against-main.patch` includes active 002 prerequisites on M. Use one appropriate route only. The external checksum manifest records final commit and tree identities to avoid self-reference.
