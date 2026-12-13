<!-- coderabbit-ai-generated:v1 -->

# WP008 · Executed test evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

Run from the repository root with Bash, Ubuntu 26.04, Node 24.21.0, Vitest 5.0.5 and Miniflare 5.20261019.2-beta. No dependency changes. Worker tests reset disposable D1 and use the repository migration pool through 0054. Persistent drill uses `cf:false`, migrations 0042–0047 and 0053–0054, test-only scan and retention tables, synthetic tokens and temporary directories removed after teardown. The Vitest runner printed its generic AI binding warning; the drills use local D1 and synthetic commands only.

## Exact command log

```bash
node_modules/.bin/vitest run apps/worker/test/sports-budget.test.ts > /tmp/wp8first 2>&1
npm run build -w @portal/pages -- --outDir /tmp/wp8-pages > /tmp/wp8build 2>&1
npm run typecheck -w @portal/worker > /tmp/wp8type 2>&1
node --test tests/integration/sports-{history-restart,pregame-restart,reconciliation-restore,scan-restore}.test.mjs > /tmp/wp8prior 2>&1
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/{sports-scan,sports-reconciliation,sports-pregame,sports-history,sports-offline,bemax-commands,bemax-sports,sports-mvp,sports-spread-compatibility,sports-icv,sports-observations,marketplace-sports-proxy}.test.ts tests/unit/sports tests/unit/sicm-readiness.spec.ts tests/migrations > /tmp/wp8reg 2>&1
node_modules/.bin/vitest run --reporter=verbose --silent=false apps/worker/test/sports-budget.test.ts > /tmp/wp8focus 2>&1
npm run typecheck -w @portal/worker > /tmp/wp8typefinal 2>&1
node --test tests/integration/sports-retention-restore.test.mjs > /tmp/wp8restore 2>&1
node_modules/.bin/vitest run --reporter=verbose --silent=false apps/worker/test/sports-budget.test.ts > /tmp/wp8final 2>&1
npm run typecheck -w @portal/worker > /tmp/wp8ts 2>&1
```

All ten commands exited 0; no test failures or skips, including preliminary runs. In order: 6 passed; Pages TypeScript and production Vite build passed (warning: some minified chunks over 500 kB); Worker TypeScript passed; 4 prior integration tests passed; 107 inherited tests in 21 files passed; 6 passed after adding abandonment evidence; Worker TypeScript passed; 1 new cold integration passed; 7 final focused tests passed after adding independent contention and deep history; final Worker TypeScript passed. First default reporter omitted metrics, so subsequent runs used verbose output. Reused unchanged inherited and restore results after the focused test extension. **Distinct: 107 + 4 + 7 + 1 = 119 passed, 0 failed, 0 skipped.** Worker package has no build script. Pages build runs the same tsc --noEmit as its typecheck. No unrelated Marketplace build, full monorepo, browser journey, remote service, Wrangler deployment or hosted CI check.

## Observations

|Trial|Size|Staged roots / pages|Outcome|Elapsed ms|Mean / peak page ms|Publish ms|Peak / total page bytes|Peak checkpoint bytes|
|---|---:|---:|---|---:|---:|---:|---:|---:|
|Successor race, fresh run|16|12 / 2|published|57|19.50 / 24|6|10771 / 12374|672|
|Cleanup control|16|12 / 2|published|58|17.50 / 23|9|9658 / 11261|672|
|256 events|16|12 / 2|published|57|19.00 / 26|6|9658 / 11261|672|
|128 roots|1|128 / 128|published|1368|9.74 / 26|108|1312 / 69283|676|
|129 roots, overflow|1|128 / 128|page budget exceeded|1149|8.87 / 35|—|1312 / 69227|644|
|129 roots, wider page|16|129 / 9|published|300|29.33 / 44|22|9658 / 69665|675|
|254 grades|16|12 / 2|published|78|29.00 / 39|7|46674 / 48277|672|
|261 grades|16|0 / 0|Dependency limit exceeded|12|—|—|— / —|565|

Single synthetic samples, not targets. Date.now elapsed includes start, empty stages and finalization, excluding seeding and the final payload query. Mean and maximum are for steps that persisted a nonempty page. Bytes are UTF-8 canonical page arrays and serialized returned checkpoints including checksum. A dash means no such operation or payload. Limits count rows, not bytes. No reliable per-Worker heap, peak RSS, physical reads, hosted CPU, cost or sustained production throughput was measured. Neither the largest value above nor a successful local run establishes a safe hosted limit.

- Final independent writer trial: 100 batches, each inserting, updating and deleting a synthetic command event. Three competing calls with additional forced changes reached nine failed attempts; 172 ms including writer, peak persisted checkpoint body 475 bytes, no page committed or published. Earlier controlled interleaving without the independent writer: 167 ms, nine staged pages, largest 4,664 bytes and peak stored checkpoint body 591 bytes, zero receipts. Stored bodies exclude the separate checksum. Scheduling affects when attempts fail.
- Exact 256 linked events preserved the control digest. At 257 the first attempt failed with no retry. Separately, 36 result revisions × 7 predictions plus two legacy grades = 254 rows, nine accepted current samples. One more confirmed revision made 261 and failed before staging. Previous receipt remained readable.
- Original 12 roots plus 116 synthetic abstentions published 128 single-root pages. One more abstention failed at page 129 with no second receipt. Size 16 processed all 129 roots in nine collection-aware pages, final eight rows. Canonical digest matched WP006 on unchanged inputs. Empty input and invalid sizes covered by inherited scan suite.
- Failure injections aborted page persistence, publication and tombstone/deletion batches. Protected deletes rejected both through helper and direct SQL. Authorized correction race yielded 200/409; inherited tests also reject Operator and missing confirmation. No prior grades or evidence rewritten.

## Restore receipts

```text
COLD 180d5e4bb23f770f7e7a25014ed094189c4ccbd49a638d37f6dd34b1eea26ea6 {"scan_abandoned":1,"scan_clock":1,"scan_pages":4,"scan_publications":0,"scan_retired":0,"scan_runs":4}
COLD 9b91a3f10420d8bce161646ac8daa3c8e48df3d7b24db224fa59d3b4f29a9fc5 {"scan_abandoned":1,"scan_clock":1,"scan_pages":14,"scan_publications":1,"scan_retired":1,"scan_runs":8}
```

These are manifest checksums and restored counts, not stable constants across new fixture IDs. Workers closed at both capture barriers. Candidate and reopened database matched schema, per-table counts and hashes, foreign keys and checkpoint evidence. First backup was between synthetic write bursts. A new burst after reopen invalidated the stale checkpoint. Before and after compaction only scan_runs and scan_retired changed. Second restore retained all three abandonment entries in order. A repeated retirement made no change. Replaying the prepublication token returned the existing receipt. Publishing the restored scanned run and resuming the interrupted run produced the same digest and exactly three receipts for three distinct runs.

## Source identity

```text
51a60ab47915f93abec5b0d988a15e2d141b8729accec2edc9db356ce389eb89  apps/worker/src/sports-scan-policy.ts
374ece3137116de1f1e00cb2284f449e60742d9785822bc081baca88b8327521  apps/worker/test/sports-budget.fixture.ts
4d6a931cc9713824bcab1ec3d76b2df8f78b90346ed57af2f9638589516b7201  apps/worker/test/sports-budget.test.ts
af1c4bde57ab3dd035d2ca81d7e33d617a588078375952eddc55c4409cd91cc1  tests/integration/sports-retention-restore.test.mjs
```

Predecessor verification and final integrity commands (repository root):

```bash
git remote -v
git rev-parse HEAD
git status -sb -uall
rg --sort path '^[0-9a-f]{64}  ' docs/architecture/audits/MAX-SPORTS-WP00{3,4,5,6,7}-TEST* --no-filename | awk '{h[$2]=$1}END{for(i in h)print h[i]"  "i}' | sha256sum -c
git status --porcelain -uall > /tmp/wp8start
cut -c4- /tmp/wp8start | xargs sha256sum > /tmp/wp8hash
sha256sum -c /tmp/wp8hash
git diff --check
git diff --cached --check
git diff --cached --exit-code
python /tmp/wp8check.py
```

The initial manifest must be captured before edits. The temporary final checker compares HEAD, branch, inventory delta, output copies and source hashes. Predecessor matches 31/31; inherited byte checks 44/44. Final seven additions only, zero staged.
