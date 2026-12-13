<!-- coderabbit-ai-generated:v1 -->

# WP009 · Verification evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

Bash in the repository root. Node 24.21.0, Vitest 5.0.5, Miniflare 5.20261019.2-beta. Cloudflare Worker pool reset per test with local migrations through 0054. Persistent drill: temporary private D1, cf:false, migrations 0042–0047/0053/0054 plus scanSchema and retentionSchema. Synthetic identities only.

```bash
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/{sports-bytes,sports-budget,sports-scan,sports-reconciliation,sports-pregame,sports-history,sports-offline,bemax-commands,bemax-sports,sports-mvp,sports-spread-compatibility,sports-icv,sports-observations,marketplace-sports-proxy}.test.ts tests/unit/sports tests/unit/sicm-readiness.spec.ts tests/migrations > /tmp/wp9tests 2>&1
node --test --test-concurrency=2 tests/integration/sports-{history-restart,pregame-restart,reconciliation-restore,scan-restore,retention-restore}.test.mjs > /tmp/wp9restart 2>&1
npm run typecheck -w @portal/worker > /tmp/wp9ts 2>&1
```

Exit 0 for each. 126/126 Vitest tests across 23 files (114 prior and 12 new), five of five Node integration tests including the extended retention drill, Worker TypeScript passed. **131 distinct tests; zero failures or skips.** Earlier overlapping checks below each exited 0: 16/16, 12/12 and 1/1 respectively. No failed preliminary test attempts. Vitest emitted a generic AI binding warning; these fixtures need no AI calls. No full monorepo, hosted, deployment or production check. Pages source unchanged; prior WP008 Pages build and TypeScript result not counted as new.

```bash
node_modules/.bin/vitest run apps/worker/test/sports-{scan,budget}.test.ts > /tmp/wp9first 2>&1
node_modules/.bin/vitest run apps/worker/test/sports-bytes.test.ts > /tmp/wp9focus 2>&1
node --test tests/integration/sports-retention-restore.test.mjs > /tmp/wp9cold 2>&1
```

## What was demonstrated

|Budget|UTF-8 bytes|Local basis and enforcement|
|---|---:|---|
|Observation payload|32,768|Half a snapshot, leaves space for metadata; exact canonical JSON before cloning and when scanning.|
|Assessment request and frozen snapshot, each|65,536|One page envelope. Includes all linked observations, findings, generated metadata and fingerprints at persistence.|
|Dependency collection, all relations per page|524,288|Eight page envelopes. SQL preflight sums text/blob bytes and snapshot lengths before the generation-guarded read; exact canonical object charge follows. Existing 256 rows per relation remains an independent ceiling.|
|Page records array|65,536|Next binary envelope above WP008’s 46,674-byte long-history page. Checked before page staging.|
|Checkpoint including checksum|2,048|Above twice WP008’s 676-byte peak. Measured before persistence and on read.|
|Abandonment array|1,024|Three fixed UUID/generation/checksum/reason entries; bounded independently of report history.|
|Final canonical findings|131,072|Above WP007’s 104,367 staged bytes and WP008’s 69,665. Charge exact WP006 digest stream including summary and punctuation before publication.|

These are explicit synthetic policy choices, not D1 quotas. JSON depth over 40 is rejected. Root and game identifier preflight caps are 2,048 and 32,768 raw bytes respectively; checkpoint and page envelopes may be tighter. Page size 1–16 and 128-page maximum remain. A staged page is not an accepted report. Whole-report overflow can leave bounded private staged pages, never a new accepted receipt. No evidence is trimmed.

- Seven parameterized tests check limit−1, limit and limit+1 via the actual shared counters against canonical UTF-8 including multibyte text, escapes and nesting. These are counter boundaries, not claims that every fixed-schema record can naturally reach its ceiling.
- Capture accepts 64, 8,192, 32,767 and 32,768 serialized payload bytes. 32,769 bytes, invalid numbers and excessive depth fail before insertion. Linked oversized command text, malformed stored snapshot shape, excessive page bytes and streamed findings overflow fail without publication. WP008’s 254/261-grade and 256/257-event tests and WP007’s 1,260-row scale trial still pass.
- Competing callers get one ordered three-attempt group. Changed page size and protected cleanup are rejected. A stable job publishes once. The seven blocked control records remain blocked.
- Cold restore after a forced second-slot insertion abort retains the first failed boundary. Removing a synthetic oversized dependency does not promote its previously rejected job. One job succeeds on its second slot. Another reaches three failures, then injected BEFORE and AFTER abandonment insert exceptions leave no new partial summary. Two recovery callers converge on a single abandonment. Reopening again preserves the evidence and historical published page. Final counts: six keyed slots (one rejected, two recovered, three abandoned), two abandonment rows including WP008, four published receipts including three prior, one retired marker.

## Six cold manifest checksums and inventories

```text
COLD 89dbe2a09d98c6ab3a8b95eabd6c6bfd3fc0d5c1c3861c73299be8bd14fd48fc {"scan_abandoned":1,"scan_attempts":0,"scan_clock":1,"scan_pages":4,"scan_publications":0,"scan_retired":0,"scan_runs":4}
COLD 153f103e1e815d23bfbffea13cb82bfccd92f14f1c202efb7e3486e1c836951d {"scan_abandoned":1,"scan_attempts":0,"scan_clock":1,"scan_pages":14,"scan_publications":1,"scan_retired":1,"scan_runs":8}
COLD 1c9c463f5ff02918b2791d50684080ad074f6457225b6cd2f7ec2a13d2469d78 {"scan_abandoned":1,"scan_attempts":3,"scan_clock":1,"scan_pages":17,"scan_publications":3,"scan_retired":1,"scan_runs":11}
COLD 41879ed566b33bfe840c33bd07e7dbeada30fcbeee63cfda855a3b7a4d5cc255 {"scan_abandoned":1,"scan_attempts":6,"scan_clock":1,"scan_pages":21,"scan_publications":4,"scan_retired":1,"scan_runs":14}
COLD a47b564f678f3ee2863f486ac21c193ba1bb3805798604fb29657cae120258ec {"scan_abandoned":1,"scan_attempts":6,"scan_clock":1,"scan_pages":21,"scan_publications":4,"scan_retired":1,"scan_runs":14}
COLD 9d21c82aedc1214ca2c7ff67068c7dfb71a3bf7725aab9a987b766ccb4fba698 {"scan_abandoned":2,"scan_attempts":6,"scan_clock":1,"scan_pages":21,"scan_publications":4,"scan_retired":1,"scan_runs":14}
```

Every restore closed the original Worker, verified the migration recipe, copied to a new candidate and compared schema, per-table hashes/counts and foreign keys across reopening. Checksums identify this execution, not later fixtures with new UUIDs. Injected rollback plus Worker recreation is not a hosted power-loss test.
