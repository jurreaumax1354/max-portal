<!-- coderabbit-ai-generated:v1 -->

# Verification and publication record

MAX-COGNITIVE-001 · `d5c5e12` · [Architecture](MAX-COGNITIVE-001-EXISTING-ARCHITECTURE-ASSESSMENT.md) · [Matrix](MAX-COGNITIVE-001-CAPABILITY-MATURITY-MATRIX.md) · [ICVs and ICVS](MAX-COGNITIVE-001-ICV-AND-ICVS-ASSESSMENT.md) · [BE-MAX](MAX-COGNITIVE-001-BEMAX-ASSESSMENT.md) · [Learning](MAX-COGNITIVE-001-LEARNING-AND-ADAPTATION-ASSESSMENT.md) · [Roadmap](MAX-COGNITIVE-001-DEVELOPMENT-ROADMAP.md)

Assessment date: 12 December 2026 UTC. `git ls-remote origin refs/heads/main` returned `d5c5e12fb1031736348625da976db061a51c387e` at initial inspection and recheck. `git log -3 --merges --format="%H %P"` establishes the following second parents. GitHub `gh pr view` supplied merge times, reviews and check rollups. No later merge appeared on that remote ref.

| Published work | Second parent → merge · UTC | GitHub evidence at inspection |
|---|---|---|
| [#25](https://github.com/jurreaumax1354/max-portal/pull/25) shared design and workspace | `e67a6e6fa7a13d571850137e34a03ca5124ba93c` → `70ac0582ed3495b774f9c4ffc5c8ae40ec4009ab` · 22:19:34 | 11 success, 4 skipped, 3 failure; COMMENTED only |
| [#26](https://github.com/jurreaumax1354/max-portal/pull/26) consent, freshness and INTEGRATION-001 | `966f6ab4c81cbf6cf2aa6d8058b3f313ccdfd7c3` → `58cc2b4891588d26a8c8b327aa160123fc90b7c0` · 22:54:46 | 11 success, 4 skipped, 3 failure; no submitted review returned |
| [#27](https://github.com/jurreaumax1354/max-portal/pull/27) stored MAX-SIM and MAX-LAYER evidence, INTEGRATION-002 | `2120ff916b427e184c26d5a372ba383069e24993` → `d5c5e12fb1031736348625da976db061a51c387e` · 23:11:09 | 10 success, 4 skipped deployments, 3 failed Workers Builds (marketplace, marketplace-worker-staging2, max-portal), CodeRabbit cancelled; no submitted review returned |

Both reported integration heads are merged. Merge does not imply approval, deployment or hosted verification. Preserve the [historical implementation report](../ux/MAX-UX-002-IMPLEMENTATION-VERIFICATION.md), [integration checks](../ux/MAX-UX-002-INTEGRATION-VERIFICATION.md) and [operational gaps](../ux/MAX-CROSS-PROJECT-INTEGRATION-ASSESSMENT.md), including earlier external build failures and unresolved original execution. Historical browser fixtures were not rerun or counted here.

## Local results

Ubuntu 26.04, Node 24.21.0, npm 11.19.0, Vitest 5.0.5. Repository root after `npm ci --no-audit --no-fund`. `vitest.config.ts` disables remote bindings and supplies local migrations and synthetic identities. Provider paths exercised with fixtures. Wrangler warns that actual AI bindings can use remote resources; no hosted inference was requested.

| Command | Observed outcome (exit 0) |
|---|---|
| `npm test` | 540 tests in 91 Portal/Worker suite files and 66 in 14 MAX-CORE files. See the matrix for which assertions count. |
| `npm run typecheck` | Pages, Worker, core test and portable targets, Marketplace and API gateway passed. |
| `NODE_ENV=production npm run build` | Pages and Marketplace built; large chunk warnings. No deployment. |
| `npm run openapi:lint` | Governance metadata validated for 91 operations; Spectral 15 warnings, zero errors. |
| `npm run openapi:test-rules` | Negative fixtures rejected missing RBAC, Governor role and authorization response metadata. |

Isolated copy of `services/beemax-model/`, Python 3.12.14, project data/serve/test extras, pytest 9.2.0, CPU torch 2.9.1. Tests used temporary synthetic data, mock backends and local artifacts.

| Command | Observed outcome (exit 0) |
|---|---|
| `python -m pytest -q tests/test_pipeline.py tests/test_training_contracts.py` | 7 passed: joins, rejection, reward, evaluation, metadata, masking and training input contracts. |
| `python -m pytest -q tests/test_native_inference.py` | 1 passed: mocked structured output and runtime lineage. Both pytest runs warned about Starlette TestClient deprecation. |
| `OMP_NUM_THREADS=1 python -m unittest test_model.PrototypeTests.test_train_reload_and_heldout_lineage` | 1 passed: 40 steps, seed 7, lower training loss, dataset hash, validation count and repeatable checkpoint reload. Optional NumPy warning. No claim of held-out improvement. |

## Evidence limits and handoff

Source review traced imports, route calls, D1 statements, adapters and test assertions. Searches included `applyICVFeedback`, `executionFeedback`, `authorizePromotion`, `PatternPromotion`, `summarizeSportsFeedback`, event names and `memoriesCreated`. Absence means no matching production path established in this checkout. Dynamic or external consumers remain unknown. No full staged training, user data export, hosted service operation, remote migration, schedule activation, real incident retry, deployment or full panel walkthrough was performed.

Open questions: which owner can attest the original media operation and MAX-SIM writer? Which executable version owns an assignment? Which corrections may supersede or be shared, retained or exported? Who approves evidence, regression thresholds and rollback? These decisions remain with the Governor and relevant owners.

Delivery scope: seven new audit files. Local requested branch `feature/max-cognitive-001-assessment`; workspace publication branch `coderabbit/max-cognitive-001-assessment/0406cf8b` targeting `main`. Check relative links, matrix references, staged scope and `git diff --cached --check` before commit. Record the final SHA and publication receipt in the task handoff, since the commit cannot include its own SHA. New PR URL, independent approval and hosted CI are unconfirmed at document creation. Review request: independently trace B3, I4, D2–D4 and the proposed P1 boundary; run normal pull-request CI. No merge or deployment requested.
