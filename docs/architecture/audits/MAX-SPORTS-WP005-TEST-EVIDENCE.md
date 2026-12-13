<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS-WP005 — Test evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. WP005 is an uncommitted working-tree change. Final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2`. Local D1 only. Live forecasting and production release: **NO-GO**.

Working directory: `/home/vercel-sandbox/workspace/repos/github.com/jurreaumax1354/max-portal`. Ubuntu 26.04.1, Node 24.21.0, npm 11.19.0, Vitest 5.0.5, Miniflare 5.20261019.2-beta, existing lockfile and `vitest.config.ts`. Local synthetic fixtures only. The existing AI binding warning appeared during Worker setup; the tests do not invoke it.

## Before implementation

```sh
node --input-type=module -e "import crypto from 'node:crypto'; import {simulate} from './services/sports-data/baseline.ts'; console.log(crypto.hash('sha256',JSON.stringify(simulate({leagueId:'league_nfl'},10000,123))))"
```

Exit 0: `80974d2fb6038dcdad59215339465df7603c4b646bc4ff36145613b6f0386c20`. The prior invocation without `import crypto from 'node:crypto';` exited 1 because global Web Crypto lacks `hash`. The inherited WP003/4 checksum comparison exited 1 only for the old WP003 Sports route; the actual route matched the later WP004 digest. Neither discrepancy required a baseline edit.

## Final commands and exits

```sh
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/sports-pregame.test.ts apps/worker/test/sports-history.test.ts apps/worker/test/sports-offline.test.ts > /tmp/wp005-focus 2>&1
node --test tests/integration/sports-pregame-restart.test.mjs tests/integration/sports-history-restart.test.mjs > /tmp/wp005-reopen 2>&1
npm run typecheck -w @portal/worker > /tmp/wp005-type 2>&1
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/bemax-commands.test.ts apps/worker/test/bemax-sports.test.ts apps/worker/test/sports-mvp.test.ts apps/worker/test/sports-spread-compatibility.test.ts apps/worker/test/sports-icv.test.ts apps/worker/test/sports-observations.test.ts apps/worker/test/marketplace-sports-proxy.test.ts tests/unit/sports tests/unit/sicm-readiness.spec.ts tests/migrations > /tmp/wp005-reg 2>&1
```

| Line | Exit | Evidence |
|---|---|---|
| 1 | 0 | 37 passed: 12 WP005, 11 WP004 and 14 WP003, 3 files. |
| 2 | 0 | 2 passed: separate WP005 and WP004 restart cases. |
| 3 | 0 | Worker TypeScript `tsc --noEmit` passed. |
| 4 | 0 | 57 passed across 16 affected service, consumer and migration files. |

No final failures or skips. Earlier overlapping runs: `npm run typecheck -w @portal/worker` exit 0; `node_modules/.bin/vitest run apps/worker/test/sports-pregame.test.ts` exit 0 (9 passed before three more tests); `node --test tests/integration/sports-pregame-restart.test.mjs` exit 0 (1 passed). These are not counted again.

## Evidence by boundary

- Cloudflare test pool: reset before each case, apply repository migrations through 0053, settle and reconcile a synthetic legacy game, upgrade with 0054, compare WP004 history. Verify multiple source fingerprints, immutable rows, canonical key order, later capture, preserved omissions, six distinct evidence findings, explicit abstention, exclusion from grading and replay, and no reliance on mutable season. Exactly one version settles after the abstentions.
- Alterations use disposable test databases with the update guard intentionally removed after testing normal immutability. Wrong game/version, corrupted envelope, changed seed, unknown algorithm, changed output, truncated output with recalculated digest and post-success corruption fail closed. Retry returns the same verification. Injected snapshot failure preserves the previous active prediction and audit count. Injected audit failure rolls back the receipt; both paths succeed after fault removal.
- Consumer tests: operator 403, default command path 400, injected Governor read equals direct inspection; Portal history retains prediction ID and excludes source references. No production route or browser UI exercised.
- Restart test bundles handlers in memory, applies focused 0042–0047, 0053 and 0054 to temporary local D1 with `cf:false`. Two dispose/reopen cycles use distinct Worker UUIDs with one directory and no reseed. First reopening validates both decisions and reproduces `neutral-baseline-v1`, `league_nfl`, seed 123, 10,000 trials and the exact digest above. The synthetic 21–7 settlement receives a confirmed 3–7 correction. Second reopening verifies unchanged evidence, original simulation, receipt and both linked grades. Foreign key check empty. Deliberate evidence corruption blocks retrieval; four grade rows across both games remain. Temporary state is removed in cleanup.

Not executed: unrelated workspace suites, frontend build, browser tests, hosted CI, remote migrations, feeds, deployment, or production verification. Results cover local API and D1 behavior only.

## WP005 source SHA-256

```text
1c47ee1efb1d4dc134082e1ec2601fa0ee673e09194bf536e4b62b940d40b7fe  apps/worker/d1/migrations/0054_sports_pregame_evidence.sql
88faf5b33559d68335f3392732cf8dc5425db7b9fda783a034930a5e01385fb0  apps/worker/src/sports-pregame.ts
32f56a98fb08966c82d402e76affc1bb8be7ab367f394ba60ae16c7dae38aa0d  apps/worker/src/routes/sports.ts
b807ca43ae57ecff9ed9cbd6cc4b035e51790126a0a5d0b8fa3eeb3aa2cc7005  apps/worker/src/routes/bemax-commands.ts
ee6064dabbdfa9549d15cc8ce56e274e0ad798a6ca5276d1fb4eb548be880231  apps/worker/test/sports-pregame.fixture.ts
23ed08f8fe2341056153fd477f2b1fc079aaf5841f4b7170c2cf3d47823d2e70  apps/worker/test/sports-pregame.test.ts
db573a13ade5a35ac9e886fb097bb990bf837b1a72d72064dc14888beb977a92  tests/integration/sports-pregame-restart.test.mjs
```
