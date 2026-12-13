<!-- coderabbit-ai-generated:v1 -->

# WP011 — Test evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

Repository root, Bash, Ubuntu 26.04, Node 24.21.0, Vitest 5.0.5, local Cloudflare test bindings and Miniflare. Synthetic only. Source hashes and start inventory are in the [implementation report](MAX-SPORTS-WP011-IMPLEMENTATION-REPORT.md).

## Final commands in table order

```bash
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/{sports-matchup,sports-bytes,sports-budget,sports-scan,sports-reconciliation,sports-pregame,sports-history,sports-offline,bemax-commands,bemax-sports,sports-mvp,sports-spread-compatibility,sports-icv,sports-observations,marketplace-sports-proxy}.test.ts tests/unit/sports tests/unit/sicm-readiness.spec.ts tests/migrations > /tmp/wp11tests 2>&1
node --test --test-concurrency=2 tests/integration/sports-{matchup-restore,history-restart,pregame-restart,reconciliation-restore,scan-restore,retention-restore}.test.mjs > /tmp/wp11restart 2>&1
npm run typecheck -w @portal/worker > /tmp/wp11ts 2>&1
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/max-sim{,-route}.test.ts tests/unit/{max-sim-scenario,bemax-simulation-command,sports-replay}.spec.ts > /tmp/wp11sim 2>&1
npm run test -w max-core -- test/icv-sports.test.ts test/sports-form.test.ts test/integration/sports-feedback.integration.test.ts test/integration/sports-runtime.integration.test.ts > /tmp/wp11core 2>&1
npm run typecheck -w @portal/pages > /tmp/wp11pages 2>&1
```

|Selection|Passed|Failed|Skipped|Exit|
|---|---:|---:|---:|---:|
|24 Vitest files: WP011 19 + inherited sports, governance, SICM and migrations 126|145|0|0|0|
|Node D1 restart, cold backup, retention and restore, one new and five inherited|6|0|0|0|
|Worker TypeScript|—|—|—|0|
|MAX-SIM and replay, 5 files|19|0|0|0|
|MAX-CORE sports, 4 files|7|0|0|0|
|Pages TypeScript|—|—|—|0|

**177 distinct passing tests**, including 20 new. No failed or skipped tests. Preliminary runs below are not additive. No full monorepo, browser rendering, production builds, hosted CI, external ingestion, hosted migrations or live verification. Cloudflare tooling emitted a general AI binding warning; the fixture does not invoke AI.

## Preliminary commands and outcomes

```bash
npm run typecheck -w @portal/worker > /tmp/wp11ts 2>&1
node_modules/.bin/vitest run apps/worker/test/sports-matchup.test.ts > /tmp/wp11first 2>&1
node --test tests/integration/sports-matchup-restore.test.mjs > /tmp/wp11cold 2>&1
node_modules/.bin/vitest run apps/worker/test/sports-matchup.test.ts > /tmp/wp11second 2>&1
```

All exited 0: initial tsc, 15/15, 1/1 and 17/17. Additional cases then covered schedule drift and included-only dimension references. Initial inspection found no checkout knowledge-base directory or existing local Wrangler D1 state. Progress reads of pending log files sometimes returned file-not-found before test processes wrote them; no test or typecheck failed.

## Reproduction and boundaries

- Worker tests reset local D1 and apply the full 55-migration inventory. Exercise real NFL normalization with a synthetic feed, all four league identities, repeats, competing attempts, collisions, two legs, neutral venues, ambiguous aliases, postponement, revised start and no post-kickoff capture. No external requests.
- Evidence tests cover missing, invalid, published-late, observed-late, ingested-late, future, expired, superseded and disagreeing data. Same inputs compare equal, raw changes and policy changes produce distinct keys. Test projected lineup quality, invalid cross-links, rejected SICM references, WP009 aggregate and multibyte size rejection, replace/delete guards, and digest damage after removing update guards only in the test database.
- Node drill applies isolated sports prerequisites 0042–0047, 0053–0054, writes the WP005 abstention, then applies 0055. Two confirmed synthetic team identities, game `research`, cutoff `2099-01-01T10:00:00.000Z`, as-of-v1. Snapshot SHA-256 **`9e9c76c1b1271ed8c30d470b7e78c9bb5820b6286fd431caa271b7dc70da8774`** in both initial and final executions. Compare the entire legacy record, stored and freshly computed snapshots and exactly one persisted snapshot after dispose/reopen, checksum-checked cold copy into a fresh directory, and second reopen. Reuse `tests/integration/sports-local-backup.mjs`; temporary stores removed. WP006 mixed restore retained 12 findings, seven blocked. No hosted equivalence claimed.
- Preservation: `sha256sum -c /tmp/wp11base`, `sha256sum -c /tmp/wp9files`, `git diff --check`, `git diff --cached --check`, `git diff --cached --exit-code`, `git status --porcelain -uall`, `git rev-parse HEAD`, `git branch --show-current`; task-local manifests. Check all 59 inherited and five tested paths, three generated document copies, expected branch/HEAD and exactly eight additions.
