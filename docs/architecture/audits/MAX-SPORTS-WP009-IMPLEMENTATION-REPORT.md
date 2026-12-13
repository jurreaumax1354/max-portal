<!-- coderabbit-ai-generated:v1 -->

# WP009 · Payload limits and durable recovery

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

**PASS for isolated keyed reconciliation.** Origin `https://github.com/jurreaumax1354/max-portal.git`. Six modified and 45 untracked initially, zero staged. WP009 adds five paths including these reports (6 modified, 50 untracked at handoff); WP010 adds only three more documents (6/53, zero staged). All 35 applicable predecessor fingerprints matched. All 51 inherited paths retained, including 18 audit files. Five inherited paths extended; two new source/test files. No production migration or runtime wiring.

## Inventory before implementation

The four league adapters and D1 writer in `services/sports-data/`, SICM arithmetic, `baseline.ts`, `apps/worker/src/routes/sports.ts`, accuracy services, `apps/worker/src/bemax/sports-orchestrator.ts`, sports ICVs, and Portal Game Center/Prediction Studio already exist. WP006 classifies, WP007 pages and fences writes, WP008 retries and protects history. WP008's invocation-local retry counter could not identify a restarted operation. WP009 adds a durable identity without changing the canonical classifier, simulation algorithm or Governor workflow.

## Exact source and test inventory (SHA-256)

```text
ad05bdbd6e09bdc46acdc5e7340b2016f1baa0e6785d77befcc397f99836d8aa  apps/worker/src/sports-bytes.ts
edfae9ffa730c87fee43deb97b783e2361f22e3ec72e643706067c7bdd1b0927  apps/worker/src/sports-pregame.ts
4568621901c1b9199d8d232b6a60c64c16cedaf155573c6651e28a716a0df713  apps/worker/src/sports-reconciliation.ts
9d8e44cc744f270ba7e5a3d4e153a0db9ff5d26211dd3cf84f47f9053078569b  apps/worker/src/sports-scan.ts
06663384afe63b7ee75c75680420bbc69d3bfc006cc8de6c5904d20085bee672  apps/worker/src/sports-scan-policy.ts
921f54ecfbbb2d133bc27dc41e85266098e743a5d18dc0ea27961c2b44369cf9  apps/worker/test/sports-bytes.test.ts
1014d08352afb506ee7c85f7c31802b4b9327888fb0da0d5ce735c0315fe7808  tests/integration/sports-retention-restore.test.mjs
```

New: sports-bytes.ts and sports-bytes.test.ts. The remaining five paths extend inherited files. Documents: `docs/architecture/audits/MAX-SPORTS-WP009-IMPLEMENTATION-REPORT.md`, `docs/architecture/audits/MAX-SPORTS-WP009-TEST-EVIDENCE.md`, `docs/architecture/audits/MAX-SPORTS-WP009-GAP-REGISTER.md`.

## Local budgets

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

The byte walker counts escaped JSON scalars, keys, delimiters and nested values before canonical sorting. UTF-16 length rejects impossible fits early; TextEncoder counts UTF-8. No full findings string is built by the paged path. Rejection is a failure, never an abstention or prediction. The old quiescent WP006 comparison helper remains for small controls; these page limits are not a replacement for raw HTTP body limits or a JS heap guarantee.

## Recovery contract

For a restartable job call `scanWithRetry(db, size, undefined, stableGroup)` with the same 1–80 character alphanumeric, dash or underscore key and size for every recovery. The caller must retain the key before starting. Legacy unkeyed WP008 invocations are separate jobs. Install the local scan schema then extended retentionSchema in a fresh disposable fixture. `scan_attempts` has a unique job/ordinal pair and unique run foreign key. A conditional run insert and slot allocation share a D1 batch. Concurrent callers resume the same durable cursor; the WP007 generation fence and publication receipt still control acceptance. Incompatible size fails. Only source changes consume a retry. No fourth ordinal is possible. Keyed attempts remain linked and protected from retirement.

After three invalidations, recovery rebuilds the ordered evidence from persisted checkpoints. A unique first run protects the abandonment insert; retries compare the existing evidence byte for byte. Before/after-insert faults roll back the summary, leaving all three invalidations available. No new correction, timestamp, evidence or release authority is synthesized. A different key is a new job. Guarantees cover one trusted database lineage and local cold restoration only.

## Starting inventory

```text
 M apps/pages/src/pages/sports/AccuracyCenter.tsx
 M apps/worker/src/bemax/sports-orchestrator.ts
 M apps/worker/src/routes/bemax-commands.ts
 M apps/worker/src/routes/sports.ts
 M services/sports-accuracy/service.ts
 M services/sports-v2/telemetry.ts
?? apps/worker/d1/migrations/0053_sports_grade_history.sql
?? apps/worker/d1/migrations/0054_sports_pregame_evidence.sql
?? apps/worker/src/sports-offline.ts
?? apps/worker/src/sports-pregame.ts
?? apps/worker/src/sports-reconciliation.ts
?? apps/worker/src/sports-scan-policy.ts
?? apps/worker/src/sports-scan.ts
?? apps/worker/test/sports-budget.fixture.ts
?? apps/worker/test/sports-budget.test.ts
?? apps/worker/test/sports-history.fixture.ts
?? apps/worker/test/sports-history.test.ts
?? apps/worker/test/sports-offline.test.ts
?? apps/worker/test/sports-pregame.fixture.ts
?? apps/worker/test/sports-pregame.test.ts
?? apps/worker/test/sports-reconciliation.fixture.ts
?? apps/worker/test/sports-reconciliation.test.ts
?? apps/worker/test/sports-scan.fixture.ts
?? apps/worker/test/sports-scan.test.ts
?? docs/architecture/audits/MAX-SPORTS-WP003-GAP-REGISTER.md
?? docs/architecture/audits/MAX-SPORTS-WP003-IMPLEMENTATION-REPORT.md
?? docs/architecture/audits/MAX-SPORTS-WP003-TEST-EVIDENCE.md
?? docs/architecture/audits/MAX-SPORTS-WP004-GAP-REGISTER.md
?? docs/architecture/audits/MAX-SPORTS-WP004-IMPLEMENTATION-REPORT.md
?? docs/architecture/audits/MAX-SPORTS-WP004-TEST-EVIDENCE.md
?? docs/architecture/audits/MAX-SPORTS-WP005-GAP-REGISTER.md
?? docs/architecture/audits/MAX-SPORTS-WP005-IMPLEMENTATION-REPORT.md
?? docs/architecture/audits/MAX-SPORTS-WP005-TEST-EVIDENCE.md
?? docs/architecture/audits/MAX-SPORTS-WP006-GAP-REGISTER.md
?? docs/architecture/audits/MAX-SPORTS-WP006-IMPLEMENTATION-REPORT.md
?? docs/architecture/audits/MAX-SPORTS-WP006-TEST-EVIDENCE.md
?? docs/architecture/audits/MAX-SPORTS-WP007-GAP-REGISTER.md
?? docs/architecture/audits/MAX-SPORTS-WP007-IMPLEMENTATION-REPORT.md
?? docs/architecture/audits/MAX-SPORTS-WP007-TEST-EVIDENCE.md
?? docs/architecture/audits/MAX-SPORTS-WP008-GAP-REGISTER.md
?? docs/architecture/audits/MAX-SPORTS-WP008-IMPLEMENTATION-REPORT.md
?? docs/architecture/audits/MAX-SPORTS-WP008-TEST-EVIDENCE.md
?? services/sports-accuracy/history.ts
?? services/sports-accuracy/projection.ts
?? services/sports-data/baseline.ts
?? tests/integration/sports-history-restart.test.mjs
?? tests/integration/sports-local-backup.mjs
?? tests/integration/sports-pregame-restart.test.mjs
?? tests/integration/sports-reconciliation-restore.test.mjs
?? tests/integration/sports-retention-restore.test.mjs
?? tests/integration/sports-scan-restore.test.mjs
```
