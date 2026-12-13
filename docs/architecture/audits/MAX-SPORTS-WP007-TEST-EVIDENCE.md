<!-- coderabbit-ai-generated:v1 -->

# WP007 · Test evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

Repository root unless specified. Node 24.21.0, Vitest 5.0.5, Miniflare 5.20261019.2-beta. Worker tests reset local D1 and apply the migration pool through 0054. Persistent trials use disposable Miniflare, cf:false, migrations 0042–0047 and 0053–0054 plus test-only scanSchema. Synthetic credentials only. No feed, AI service or hosted D1 needed.

## Executed checks

```sh
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/sports-scan.test.ts apps/worker/test/sports-reconciliation.test.ts apps/worker/test/sports-pregame.test.ts apps/worker/test/sports-history.test.ts apps/worker/test/sports-offline.test.ts apps/worker/test/bemax-commands.test.ts apps/worker/test/bemax-sports.test.ts apps/worker/test/sports-mvp.test.ts apps/worker/test/sports-observations.test.ts > /tmp/wp7tests 2>&1
node --test tests/integration/sports-reconciliation-restore.test.mjs tests/integration/sports-pregame-restart.test.mjs tests/integration/sports-history-restart.test.mjs > /tmp/wp7restart 2>&1
npm run typecheck -w @portal/pages > /tmp/wp7pages 2>&1
npm run typecheck -w @portal/worker > /tmp/wp7worker 2>&1
SPORTS_FIXTURE_PREVIEW=1 node --test tests/integration/sports-scan-restore.test.mjs > /tmp/wp7int2 2>&1
node_modules/.bin/vitest run apps/worker/test/sports-scan.test.ts > /tmp/wp7focus 2>&1
SPORTS_FIXTURE_PREVIEW=1 node --test tests/integration/sports-scan-restore.test.mjs > /tmp/wp7intfinal 2>&1
npm run typecheck -w @portal/worker > /tmp/wp7workerfinal 2>&1
```

All eight exit 0. In order: 65/65 (57 inherited and eight new), 3/3, Pages pass, Worker pass, 1/1, 9/9, 1/1, Worker pass. Last three recheck the direct cursor seek and added dependency overflow test. Unchanged inherited suites and Pages carried forward. **70 unique tests passed, zero failed or skipped** (57 + 9 Worker, 3 + 1 integration). No repeated test counted twice.

Earlier development attempts from the same root:

```sh
npm run typecheck -w @portal/worker > /tmp/wp7type 2>&1
node_modules/.bin/vitest run apps/worker/test/sports-scan.test.ts > /tmp/wp7first 2>&1
node_modules/.bin/vitest run apps/worker/test/sports-scan.test.ts > /tmp/wp7second 2>&1
SPORTS_FIXTURE_PREVIEW=1 node --test tests/integration/sports-scan-restore.test.mjs > /tmp/wp7int 2>&1
```

Respectively: exit 2 TS2339 resolved by narrowing Worker DigestStream type; exit 0 two passed; exit 1 six passed and one failed (additional complete chain survived, corrected new assertion to inspect damaged ID and compare full control); exit 1 zero passed and one failed (internal _cf_METADATA rejected by fixture name guard; restricted inspection to application and scan namespaces). No skips. No inherited expectations weakened.

## Final scale and compatibility

|Extra games|Source rows|Findings|Pages|Peak / configured|Checkpoints|Resumes|Worker ms|Wall ms|Page bytes|Blocked|
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|0|124|12|3|8 / 8|8|1|82|91|11262|7|
|4|195|20|3|8 / 8|8|1|132|141|17054|7|
|16|408|44|7|8 / 8|12|1|239|247|34479|7|
|64|1260|140|19|8 / 8|24|1|774|782|104367|7|

One local sample each, zero failed scans and zero discarded roots in this series. Blocked findings are retained. Source totals include all 18 sports and command tables, including ancillary governance rows; processing counts are distinct reconciliation roots, not physical SQL reads. Checkpoints count durable transitions including creation, pause, empty stage advances and publication. Worker elapsed time includes pause/resume and digest; Node wall includes measurement queries and dispatch, excluding seeding. Bytes sum canonical page arrays only. Peak heap, CPU, billing, physical reads, hosted query ceilings and production capacity were not measured. No local D1 limit error observed in these four runs.

|Table|Control|+4|+16|+64|
|---|---:|---:|---:|---:|
| bemax_command_events | 6 | 9 | 18 | 54 |
| bemax_command_proposals | 2 | 3 | 6 | 18 |
| sports_accuracy | 9 | 13 | 25 | 73 |
| sports_games | 2 | 6 | 18 | 66 |
| sports_governance_log | 37 | 62 | 137 | 437 |
| sports_grade_revisions | 23 | 28 | 43 | 103 |
| sports_injuries | 0 | 0 | 0 | 0 |
| sports_leagues | 4 | 4 | 4 | 4 |
| sports_play_events | 0 | 0 | 0 | 0 |
| sports_players | 0 | 0 | 0 | 0 |
| sports_prediction_versions | 9 | 13 | 25 | 73 |
| sports_predictions | 9 | 13 | 25 | 73 |
| sports_pregame_assessments | 9 | 17 | 41 | 137 |
| sports_replay_verifications | 1 | 5 | 17 | 65 |
| sports_result_revisions | 4 | 9 | 24 | 84 |
| sports_simulations | 7 | 11 | 23 | 71 |
| sports_standings | 0 | 0 | 0 | 0 |
| sports_teams | 2 | 2 | 2 | 2 |

Control primary statuses: COMPLETE 1, LEGACY_NO_EVIDENCE 2, ABSTENTION 3, INCOMPLETE 1, MISSING_REFERENCE 1, IDENTITY_CONFLICT 2, FINGERPRINT_MISMATCH 2. Overlaps: missing 2, conflict 2, fingerprints 3, corrected 7, derived-only 1, blocked 7, review 7. Seven blocked in all four datasets. Accepted samples 9, 13, 25, 73; no accuracy inference. Same-state control and paged digest in scale trial: `1b0546816e844e49a21fb67270dad8b8a64bb6a89a6eca1b6f2d9323bbb45821`.

Original WP006 log /tmp/w6restart and test evidence contain `3c8cd94dbdf8e0a217fab72a2a785161ef8a79c45667692be9fdc5ad5f29d34c` and manifest `55aee8d31ea0d40b5fb88a9822eb4392c8a7a871928b7ef6af86ddc606d0ce5f`. That ephemeral database was not retained. Fresh UUIDs and capture times change the hashed findings; new backup includes scan tables. No assertion of historical byte equality. Same-input WP006 vs WP007 canonical comparison after cold restore:

```json
{
  "control": "e290a604decf048ed72884b3403cb38ebe84f8202dd9968e34f1e30ce772e897",
  "restored": "e290a604decf048ed72884b3403cb38ebe84f8202dd9968e34f1e30ce772e897",
  "interrupted": "85443d53cc6faaa249c461b2fcd06193cef015b2725f736fe25b259f11af5278",
  "published": "2e5c020c4798b119639c63be97fb0f502389da98b3fd5ed5734cd6e361cb622d",
  "checkpoint": "954b67296675b1ee0d76cd8a685cbde0d3af98eb046931c1cb31b3cf22f9c680"
}
```

## Fault and recovery checks

- Empty, uneven and exact stage endings; invalid sizes, cross-run token, missing and altered checkpoints, incompatible version, staged corruption. 257 additional linked synthetic read events fail closed; no receipt.
- Pending work remains private. Concurrent page requests yield one page. Abort before checkpoint update at pages 0, 1 and 3 (later assessment collection) preserves prior page count and cursor. Explicit pause and prepublication completion are private. An injected source write during finalization rolled back; concurrent publication and discarded acknowledgements returned one receipt on retry. Direct duplicate insert rejected.
- New prediction, committed prepublication update, event deletion and changed source fingerprint invalidate affected runs. Fresh control identifies corrupted record. Operator 403, missing confirmation 400, competing confirmations 200/409, exact replay acknowledged; all original grades plus seven new, no publication on stale boundary.
- Close after one page and pause, hash files and schema/inventory, restore to a fresh candidate, compare checkpoint and boundary in a different Worker, resume and publish. Repeat after publication and verify identical receipt, table counts/hashes and foreign keys. Wrong migration inventory and damaged file rejected. WP006 cold-copy regression covers interrupted candidates. Whole-table comparison only for small backup controls, never scale pagination.
- Paged Governor command returns the same three records as control page one. Static rendering suppresses tables for pending, running, interrupted, failed and completed. At workspace root, preview commands (exit 0) showed three rows, two legacy records marked no evidence and Published · Page 1 of 4:

```sh
curl -fsSI http://localhost:4176/wp007.html
coderabbit-agent-browser open http://localhost:4176/wp007.html
coderabbit-agent-browser eval '({rows:document.querySelectorAll("tbody tr").length,text:document.body.innerText})'
```

Local rendered HTML only. Full monorepo, full browser journey, CI, deployment and hosted data not exercised.

## Tested source SHA-256

```text
348eba3b797072d50d4d267c0759389b6ca88e6280f57afd0672b8bb91ac9bb8  apps/pages/src/pages/sports/AccuracyCenter.tsx
ca13399e22c2882988c4592b476547834bc632598d66482c6443cad18049eade  apps/worker/src/routes/bemax-commands.ts
021baeb83803fc8a6c14ddf501f33b8682bb8718a291790f3dec4165e6a49b55  apps/worker/src/sports-reconciliation.ts
d555f369ccd4a16c927f53675ce3d130b28499b61f305b8aadac5331dacdbe6c  apps/worker/src/sports-pregame.ts
ed37a796730e8b670623c9026d5b8a7671f28ed197b99d89990eec805c5c55aa  services/sports-accuracy/history.ts
0a18505e33bf2a76a76550fc663417fb0ee396bd4230924c9a4a860c555cfac0  apps/worker/src/sports-scan.ts
3fa29ede9dc7b1d2bf3ccbf4bc75f25ba909da52e5ecaadf79a734cecc8f212e  apps/worker/test/sports-scan.fixture.ts
4e54723bfb1c5eba27821e92489bdd965cda355a9b7e01624e8986e9bd852474  apps/worker/test/sports-scan.test.ts
abf4714b32757a46494f38f792dc837a402aca0d14d8a9b936bb0b462539e5d6  tests/integration/sports-scan-restore.test.mjs
```
