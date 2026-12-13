<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS-WP004 — Test evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. WP004 is an uncommitted working-tree change. Final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2`. Local D1 only. Live forecasting and production release: **NO-GO**.

Working directory: `/home/vercel-sandbox/workspace/repos/github.com/jurreaumax1354/max-portal`. Ubuntu 26.04.1, Node v24.21.0, npm 11.19.0, Vitest 5.0.5, Miniflare 5.20261019.2-beta; repository lockfile and `vitest.config.ts`. Synthetic identities, synthetic scores and local D1 only. No external feed or production credentials required. Worker configuration emitted an AI-binding advisory; these checks do not invoke that binding.

## Final invocations in order

```sh
node_modules/.bin/vitest run apps/worker/test/sports-history.test.ts apps/worker/test/sports-offline.test.ts > /tmp/wp004-focused 2>&1
node --test tests/integration/sports-history-restart.test.mjs > /tmp/wp004-restart4 2>&1
npm run typecheck -w @portal/worker > /tmp/wp004-ts2 2>&1
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/bemax-commands.test.ts apps/worker/test/bemax-sports.test.ts apps/worker/test/sports-mvp.test.ts apps/worker/test/sports-spread-compatibility.test.ts apps/worker/test/sports-icv.test.ts apps/worker/test/sports-observations.test.ts apps/worker/test/marketplace-sports-proxy.test.ts tests/unit/sports tests/unit/sicm-readiness.spec.ts tests/migrations > /tmp/wp004-reg 2>&1
```

| Line | Result | Exit |
|---|---|---|
| 1 | 25 passed in 2 files: 11 WP004, 14 WP003. Zero failures or skips. | 0 |
| 2 | 1 passed, 0 failed, 0 skipped. Fresh Worker and persistent temporary D1. | 0 |
| 3 | Worker `tsc --noEmit` passed. | 0 |
| 4 | 57 passed in 16 files, zero failures or skips. Commands, orchestration, sports, proxy, unit and migration regressions. | 0 |

## Earlier attempts

- `npm run typecheck -w @portal/worker`: exit 0 before the final tests. `node_modules/.bin/vitest run apps/worker/test/sports-history.test.ts`: exit 0, first 9 passed before two additional scenarios. These overlap final coverage.
- `node --test tests/integration/sports-history-restart.test.mjs`: attempt 1 exit 1 (one failed, unsupported legacy constructor options); attempt 2 exit 1 (one failed, reopened database missing tables because option conversion displaced the persistence directory). Passing `resourcePersistencePath` inside `convertV4MiniflareOptions` fixed the fixture. Attempt 3 exit 0 (one passed); line 2 repeated after adding metric recomputation. Failed attempts are not counted as passes.

## Assertions and reconciliation report

The Cloudflare test pool resets local state before each scenario, applies the repository chain through 0052, creates a pre-upgrade game through existing settlement, then applies outstanding migration 0053. Prediction versions `pred_version_p1` and `pred_version_p2` are separate samples. They are not historical NFL forecasts.

| Scenario | Observed result |
|---|---|
| Upgrade | Original rows and Portal summary unchanged; no automatic import. |
| `fixture`, final 21–7 | `imported`, count 2, original IDs `acc_pred_version_p1`, `acc_pred_version_p2`. Preserved settlement timestamps and Brier values. Retry `already-imported`, count 2. |
| Duplicate / conflict | Duplicate version insert rejected by UNIQUE. Conflicting 99-point legacy score or mismatched predicted total returns `conflict`; original readings retained. |
| Access | Operator 403; false/absent confirmation 400; another Governor 404. Without adapter, preview 400 and execution 409. |
| Corrections | `legacy:fixture` → `r2` (3–7) → `r3` (24–21), six version grades. First four unchanged after r3. Receipt for r2 replays after r3. Ordinary resettlement inserts nothing. Direct history updates/deletes and original metric update rejected; foreign key check empty. |
| Parallel writers | Competing proposals for the same predecessor yield 200 and 409. Third stale proposal 409. Four grades, one successor. |
| Injected failures | Import failure on second version leaves zero results. Separate aborts at result, second grade and completed event each leave one original result, two grades, pending proposal and only proposed event; retry succeeds after removing the fault. |
| Consumers | For r2, sample stays 2, win fraction 1 → 0, mean Brier 0.425. Portal summaries, BEEMAX metrics and telemetry agree; governed inspection equals private history and prediction history is unchanged. |
| WP003 path | Synthetic seed 123 gives 0.5961; settlement, import and correction retain original prediction and simulation IDs. This is a reproducibility assertion only. |

The Node test bundles Worker handlers in memory, applies focused dependencies 0042–0047 and 0053 to a unique temporary Miniflare D1 directory, and confirms a correction. It disposes the runtime and database, recreates the Worker with a different instance UUID and the same directory, and does not migrate or seed again. Full history including actor and confirmation matches; recomputing each metric from persisted inputs matches both current rows. Receipt retry, import retry, governed inspection and repeated reads preserve history. Portal sample remains two. The test disposes the second runtime and removes the directory in cleanup.

Not run: workspace-wide suites, frontend build, browser tests, hosted CI, external feeds, remote or production migrations, deployment and production runtime checks. Scope is local Worker/API and D1 behavior; no UI or hosted parity inference.

## WP004 input SHA-256

```text
dd7b937cf32399db4b3a60b4e6a5a013fa2845ebbf86b5b68ec47643168e759c  apps/worker/src/bemax/sports-orchestrator.ts
b5d5c01121ba25ab4b667381cacc4127bba98b41198362f23a3c2c8e7053bdb4  apps/worker/src/routes/bemax-commands.ts
6756bba11eb3718ffaac0963cb65bfa4a09bd5849445d0e13ab9ff18a4a38566  apps/worker/src/routes/sports.ts
8ab9712f5fbbfed661f19a31fd55f1752c0b1d7502a934a54350c8fddd0e9a94  services/sports-v2/telemetry.ts
c0153fb910be193da89b6100a342468015933a7fdf17180e38cc939537874fc2  apps/worker/d1/migrations/0053_sports_grade_history.sql
7d843128c62afc3eefdd048b1958673a65a2004eb608fbe6bbbd7540297c4e81  apps/worker/test/sports-history.fixture.ts
6de049d9e1b3bde95f827f9889125be4504668289a8f434e547791c84bd51d0b  apps/worker/test/sports-history.test.ts
614d33c821bbdc182fc01ea5adc7d95a12b0613ee373bf4f250ea443ca5dfca3  services/sports-accuracy/history.ts
d954043e25f29e308545cd4944662dc1b48f5ff67d3029f7f9cc84a7ea3a9d8d  services/sports-accuracy/projection.ts
f0816b531ca3685c1af3085b132f696f237fb278e4c2c943bc95e660fa0d71ae  tests/integration/sports-history-restart.test.mjs
```
