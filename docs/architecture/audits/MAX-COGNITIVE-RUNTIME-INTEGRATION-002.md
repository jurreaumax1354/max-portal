<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-RUNTIME-INTEGRATION-002 · Controlled recovery verification

15 December 2026 UTC · **A–D passed locally. Live integration and independent human witnessing remain open.** [Ownership](MAX-COGNITIVE-RUNTIME-INTEGRATION-002-OWNERSHIP-REGISTER.md) · [Authorization packet](MAX-COGNITIVE-RUNTIME-INTEGRATION-002-HOST-AUTHORIZATION-PACKET.md) · [Independent protocol](MAX-COGNITIVE-RUNTIME-INTEGRATION-002-INDEPENDENT-RECOVERY-PROTOCOL.md)

## Source and custody

- Requested post-#57 `da9019feef838940f5d6619b49a2da2648440460`. `git fetch origin main` and `git ls-remote origin refs/heads/main` identified #58 `52b6cc0f3c4394a2a9fd07853208e4d59d24474d`, tree `d8970b184e1b45e0fc717f9ed3b0c238c2d4d8e0` (M). Eleven intervening paths include sports, rollback fixtures, Vitest and Portal layout. No overlap with recovery internals. Use #58's layout effect; remove the remaining assignment to its deleted focus ref. This is a one-line deletion relative to M. No sports changes.
- Clean branch `coderabbit/max-cognitive-repository-audit/c6b60741` at published `3784164554616274d9e47b261a1cb6c79c74f25a` (RECONCILE-002), tree `a47a8afa67a33bb733b23e378036f5648214eaad`. Local implementation `8c8897d36ac2a40a686b3408de1533e51dd21bd5`, tree `b15c69a5e854c28910c79976cfc42a192d5bdd0a`. No history rewrite or remote merge. `git merge-tree --write-tree 52b6cc0f 8c8897d3` produced `dd6cf87bdf7705581fb2a12fc15cf8afdd9f16a2` without conflicts.
- **Tested integration tree** `850f26ba058ffb2eb8f191a32c7bfa66e7840768` (T): M plus the five files below from the implementation commit. Diff from the computed combined tree: only seven prior custody files (two byte copies and five reports). All 1,746 tracked inputs compared by Git blob ID. This is an isolated test tree, not a published commit. Source package `MAX-COGNITIVE-RUNTIME-INTEGRATION-002.patch` SHA-256 `3a29c6a68fbdbd9b0a953f78c583ea652424a6fd0439aac0f5da42e02a48d16b`; applying to a temporary M index reproduced T. Documentation follows in a separate local commit.

| T path | SHA-256 |
|---|---|
| `apps/pages/src/layouts/MainLayout.tsx` | `7c3747d70771534b522eff287457647983acc6caf0cde7c5a65694239c97ae57` |
| `apps/worker/test/gateway.test.ts` | `454fbfebb7c37da352afd732618efeb5b6a98856b86baf4e51901077153300d9` |
| `max-core/simulation/engine.ts` | `25881350d7f6c627866dbe07de88eb75bc853c2a53112918517965f789f5b452` |
| `max-core/state/value.ts` | `58a2e175d112714f76f1e407c3ffff8726bf84b56403d3b540985d01aeef3f34` |
| `services/api-gateway/src/services/host-checkpoint.ts` | `eed4b8e3c87df14c5e4507ab9ba68a289896715c5b27d0840e84326299ef0dfe` |

## Findings and implementation

The [001 plan](MAX-COGNITIVE-RUNTIME-INTEGRATION-001-TEST-PLAN.md) identified four missing challenges. Before this change an internally inconsistent but correctly hashed snapshot returned usable gateway services. Replay validated events but discarded the terminal accumulator. The smallest integration point is `recoverHostCheckpoint` behind `apps/worker/src/gateway.ts:58` (`recoveredGatewayServices`), not a new HTTP route. The routine now rechecks authority after storage synchronization and before lookup. It uses the existing simulation stable JSON routine, moved to internal state utilities, to compare independent replay against the saved descriptor and freshly recaptured stopped ICV. `copyJson` rejects non-JSON input. Object keys may be reordered; array order and fields matter.

**Compatibility boundary:** no changed function signature, wire schema or public binding. Stateful host callbacks must now return the complete serializable ICV state. A partial accumulator or no return previously could succeed and now fails closed. No production caller supplying a stateful reducer was located. Stateless adapters retain arbitrary replay accumulators, with no state equivalence claim. Existing synchronous provenance and sequential awaited replay remain distinct. Validation covers the selected ICV state, not every object or an external provider's internal state. Correct interpretation of event inputs remains the independent reducer's responsibility.

| Challenge | Executable evidence in `apps/worker/test/gateway.test.ts` | Local result |
|---|---|---|
| A · expiry and withdrawal | 234–261: expired/revoked issuing sessions; revoke between synchronization and lookup | Both preflight cases: zero recover/get/set/remove/sync calls, no comparator or factory. Mid-sync withdrawal prevented lookup. |
| B · terminal state | 262–271: derive total 7 and count 2 from 4 and 3, independent of the snapshot; compare after factory restore | Equivalent reordered fields passed. Incorrect total, omitted count, null and factory ignoring restore rejected. Existing `max-core-storage.test.ts` covers altered bytes, incomplete dependencies and foreign scope. |
| C · repeated recovery | 272–305: signed Governor explicitly starts a project via the existing claim/assignment and `handleProjectICV` path. Local inference throws; operation becomes uncertain. Recover the prior checkpoint twice from fresh stores. | Exactly one initial dispatch and simulated provider call; zero additional calls, initializations or ICV executions. Two factory calls and four event comparisons. Both reads STOPPED; start denied. Operation, step, orchestration event and durable checkpoint rows unchanged. |
| D · factory-time revocation | 306–325: initiate D1 revocation inside the factory, confirm one changed session row, retry and exercise old handles | Recovery denied, earlier ICV/provenance reads denied, later attempt refused before another factory. Same four ledgers unchanged; no initialization or execution. |

The numerical checkpoint predates the uncertain attempt and is synthetic. It does not convert that attempt to a success or prove a live executor-to-recorder feed. `SyncStorage.recover()` can synchronize pending changes; use an isolated store with an empty outgoing journal. The gateway requires current authorization, but trusted low-level save and optional low-level caller checks are not an external storage ACL. Checks cannot undo an already running external call. Pure factories and storage-side fencing remain required. Normal `gatewayApi` still omits a host. No host identity was invented.

## Verification ledger

Ubuntu 26.04, Git 2.53.0, Node 24.21.0, npm 11.19.0, Vitest 5.0.5, locked dependencies `package-lock.json` SHA-256 `0d71e010a3f95b458ae412ab54feaf08a8fef25465cc5190a1331a8a1f70ccc0`. From a clean M archive use `git apply` with the patch above and the repository's locked dependencies (`npm ci --include=dev --no-audit --no-fund` for a fresh environment; this run copied installed dependencies). Tests used `/tmp/runtime002`, local D1, test migrations, synthetic identities, no remote provider. Counts overlap.

| Command | Scope and result |
|---|---|
| `node_modules/.bin/vitest run --maxWorkers=1 apps/worker/test/gateway.test.ts` | Before production change: M plus first test draft, 16 passed and 1 failed (incorrect terminal state accepted). Final T: 18 passed, 0 failed, 0 skipped, including six new cases. |
| `node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/gateway.test.ts apps/worker/test/max-core-storage.test.ts tests/integration/project-orchestration.spec.ts tests/integration/project-icv-gateway.spec.ts apps/pages/src/api/__tests__/runtime-readiness.test.ts` | Intermediate 69/69 across 5 files, before replacing seeded uncertain row with actual signed start and correcting layout. Superseded by final gateway and root runs. |
| `npm run test -w max-core` | 68 passed in 14 files, no failures/skips. Same MAX-CORE inputs as T; run before final gateway fixture and Pages edits. |
| `npm run typecheck` | Initial integration: 4/5 workspaces; Pages TS2304 `MainLayout.tsx:67` stale #58 `focusOnReveal`. Final T: 5/5, exit 0. |
| `npm run build` and `npm run build -w max-core` | T: Pages and Marketplace built (both Vite chunk warnings over 500 kB); MAX-CORE built. Both commands exited 0. |
| `node_modules/.bin/vitest run --maxWorkers=2` | T: 987 passed in 128 files, 0 failed, 0 skipped, exit 0 (211.89 s). Includes the prior sports regression suite. This result applies to T, not untouched M. |
| `PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" npm run test:e2e -- tests/playwright/portal-shell.spec.ts tests/playwright/project-orchestration.spec.ts tests/playwright/bemax-hud.spec.ts` | T: 13 passed, 0 failed, 0 skipped; includes keyboard reveal, Governor queue, host status failures, confirmation versus execution. |

Playwright used shared cloud Chromium through `tests/playwright/fixtures.ts`, Vite `npm --prefix /tmp/runtime002 run dev:pages`, and `playwright.config.ts` local D1 migrations and local development Worker. Wrangler warns that AI bindings can access remote services; test routing used local fixtures. No hosted inference, deployment, live binding, remote persistence trial or independent operational witness. Browser checks were selected, not the entire browser suite. No new hosted CI or release claim. Prior OpenAPI/RBAC checks are historical evidence on unchanged contracts, not fresh executions.

## Custody and decisions

The [historical register](MAX-COGNITIVE-RECONCILE-002-HISTORICAL-RECOVERY.md) remains open. Rechecked Inputs (empty), previous Outputs, `GIT_NO_LAZY_FETCH=1 git cat-file --batch-check` for both 003/004 commits and trees (all missing), original branch and [source task](/code/tasks/5a3c0fec-e8a5-4d1e-9da1-b2d6c063a38e) delivery result (still #50 head `7a15b18acc9b3137b81965e05b37382e4aa63a51`). No verified 005 export. Custodian action remains: supply unchanged bundles, patches, parent identities, checksums and manifest or authoritative location. Preserve and compare before any integration. This is new work, not historical source recovery.

The earlier #56 failures remain recorded on that revision. The [independent P4 dossier](MAX-COGNITIVE-RECONCILE-001-P4-REVIEW-DOSSIER.md) and historical hosted/staging/release dispositions remain open. P4 needs independent human review and recorded Governor acceptance. P5 implementation/activation and P7 adoption remain gated. The next operational decision is nomination of the six roles followed by a bounded, separately authorized host proposal. No live action follows from these tests.
