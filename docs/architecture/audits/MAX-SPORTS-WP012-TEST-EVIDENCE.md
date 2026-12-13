<!-- coderabbit-ai-generated:v1 -->

# WP012 — Test evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

Repository root, Bash, Ubuntu 26.04, Node 24.21.0, Vitest 5.0.5, Miniflare 5.20261019.2-beta. No external feed. [Source hashes, measurement rules and inventory](MAX-SPORTS-WP012-IMPLEMENTATION-REPORT.md).

## Executed on final inputs

```bash
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/{sports-sicm,sports-matchup,sports-bytes,sports-budget,sports-scan,sports-reconciliation,sports-pregame,sports-history,sports-offline,bemax-commands,bemax-sports,sports-mvp,sports-spread-compatibility,sports-icv,sports-observations,marketplace-sports-proxy}.test.ts tests/unit/sports tests/unit/sicm-readiness.spec.ts tests/migrations > /tmp/wp12tests 2>&1
node --test tests/integration/sports-sicm-restore.test.mjs > /tmp/wp12cold 2>&1
npm run typecheck -w @portal/worker > /tmp/wp12finalts 2>&1
```

|Selection|Passed|Failed|Skipped|Exit|
|---|---:|---:|---:|---:|
|Worker and unit selection, 25 files (11 focused + 145 inherited)|156|0|0|0|
|Fresh Worker and D1 cold restore|1|0|0|0|
|Worker TypeScript|—|—|—|0|

157 distinct tests run this turn. Preliminary `node_modules/.bin/vitest run apps/worker/test/sports-sicm.test.ts > /tmp/wp12first 2>&1` passed 11/11 and `npm run typecheck -w @portal/worker > /tmp/wp12ts 2>&1` passed, both exit 0 before the final explanatory signal text. Neither counted twice. No failed test attempts. Test tooling issued its generic AI-binding warning; no model or remote provider was invoked.

## Assertions

- Synthetic `research` game, NFL teams h and a. Two confirmed identities, 24 field observations, one delayed. WP011 snapshot selection at 10:00 and 16:00 UTC on January 1, 2099. Home v1 scores TI 4, PS 3, FR 2, MG 4, CP 1, CSP null then 5. First index null; later `4+3+(5-2)+4+(5-1)+5=23`. Away MG 1, CI 20 at both times. Synthetic research examples only. Under v2 the reported replacement field cannot support FR or CI.
- Tests reject unsupported or invalid score domains, missing support, unmeasured low scores, operational scope, caller-supplied CI, score and approval, invalid team/version, mismatched historical contests and post-publication panels. Conflicting MG evidence preserves references and withholds CI. Exclusions never support the score. Later eligible TI update changes 4 to 5 without changing the original, and identical requests retain the original receipt. Guarded update, delete, replacement and deliberate corruption after removing a disposable test trigger were exercised.
- Consumer projection verifies simulation and prediction references, abstention, structured explanations and no prediction row. Inherited tests exercise SICM arithmetic, WP003 offline grading, WP004 governed corrections, WP005 evidence, WP006 reconciliation, WP007–009 scan controls, WP011 identity and timing, existing prediction routes, BEEMAX, providers and migrations.
- Worker fixtures apply the complete 56-file migration inventory. Cold drill uses 0042–47 and 0053–56. It freezes a WP011 snapshot before 0056, compares it afterward, creates four receipts, disposes Miniflare, reopens, then uses `tests/integration/sports-local-backup.mjs` to verify a cold copy and restore to a fresh directory. All four stored rows are read and verified before repeating assessment requests on reopening. Full record equality includes the original creation time. Temporary directories disposed.

## Deterministic receipts

Order: synthetic label, cutoff, team, CI, assessment SHA-256, WP011 snapshot SHA-256, research specification SHA-256.

```text
Synthetic SICM 2099-01-01T10:00:00.000Z h null 4e8057d4ab91443e1e6d4941757190d292425525a2bb870a17f97ef449d4a4cd 6e10c4c8a18d4b380b83978e04f4d1babec9fa51063204cc0c72d770c99185aa fef6564b291db6c17b1377e842e9fc35a00545e821c4bf100ac81874aab4eb6f
Synthetic SICM 2099-01-01T10:00:00.000Z a 20 650e8a03a08a9daf409666f75866ff8c82bd40cac971460673e8dc2e6b914c0b 6e10c4c8a18d4b380b83978e04f4d1babec9fa51063204cc0c72d770c99185aa fef6564b291db6c17b1377e842e9fc35a00545e821c4bf100ac81874aab4eb6f
Synthetic SICM 2099-01-01T16:00:00.000Z h 23 609700ca9c2e3145f150623f047554c72c699938ffaac3c112e1a98cb345f4c5 293b7f02b316d01a1987ee4d15c79f29212e59a470cf6221d1346b12da613ffa fef6564b291db6c17b1377e842e9fc35a00545e821c4bf100ac81874aab4eb6f
Synthetic SICM 2099-01-01T16:00:00.000Z a 20 2e4c5fdf81f230dc8f60f4ed80a2d2ff3633b19949d46889753ff9a76fe79933 293b7f02b316d01a1987ee4d15c79f29212e59a470cf6221d1346b12da613ffa fef6564b291db6c17b1377e842e9fc35a00545e821c4bf100ac81874aab4eb6f
```

## Reused, not counted as fresh runs

The WP011 evidence records exit 0 for each command below: six legacy restart/restore drills explicitly select their prior schema; 19 MAX-SIM tests, seven MAX-CORE tests and Pages typecheck use unchanged consumer inputs and configuration. No changes to their source or the lockfile. WP012 consumer adapters are tested in the fresh selection.

```bash
node --test --test-concurrency=2 tests/integration/sports-{matchup-restore,history-restart,pregame-restart,reconciliation-restore,scan-restore,retention-restore}.test.mjs > /tmp/wp11restart 2>&1
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/max-sim{,-route}.test.ts tests/unit/{max-sim-scenario,bemax-simulation-command,sports-replay}.spec.ts > /tmp/wp11sim 2>&1
npm run test -w max-core -- test/icv-sports.test.ts test/sports-form.test.ts test/integration/sports-feedback.integration.test.ts test/integration/sports-runtime.integration.test.ts > /tmp/wp11core 2>&1
npm run typecheck -w @portal/pages > /tmp/wp11pages 2>&1
```

No full monorepo, browser rendering, hosted CI, production build, hosted D1, live ingestion or deployment checks. Final preservation check `python /tmp/wp12check.py` verifies 67 inherited hashes, six new tested paths, three generated report copies, `git diff --check`, `git diff --cached --check`, `git diff --cached --exit-code`, `git status --porcelain -uall`, `git rev-parse HEAD` and `git branch --show-current` against the starting manifest.
