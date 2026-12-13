<!-- coderabbit-ai-generated:v1 -->

# WP007 · Bounded reconciliation and concurrent recovery

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

**PASS for the local synthetic scope.** A stable generation is required from start through publication. The drill rejects changes instead of repairing history. No hosted operation, migration, provider, live forecast, Marketplace change, staging, commit or push.

## Baseline and inventory

Origin https://github.com/jurreaumax1354/max-portal.git. Starting 6 modified, 31 untracked, zero staged; final 6 modified, 38 untracked, zero staged. WP003–006 are working-tree inputs, not committed at HEAD. Checked all 27 inherited source hashes against the latest applicable package evidence before changes. Inspected all twelve WP003–006 audit files (implementation reports, test evidence, gap registers), migrations through 0054, Worker offline, history, evidence, reconciliation and BEEMAX command paths, Accuracy Center, fixture and restart tests, cold copy helper, pagination and D1 configuration. Exact inherited inventory:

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
?? apps/worker/test/sports-history.fixture.ts
?? apps/worker/test/sports-history.test.ts
?? apps/worker/test/sports-offline.test.ts
?? apps/worker/test/sports-pregame.fixture.ts
?? apps/worker/test/sports-pregame.test.ts
?? apps/worker/test/sports-reconciliation.fixture.ts
?? apps/worker/test/sports-reconciliation.test.ts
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
?? services/sports-accuracy/history.ts
?? services/sports-accuracy/projection.ts
?? services/sports-data/baseline.ts
?? tests/integration/sports-history-restart.test.mjs
?? tests/integration/sports-local-backup.mjs
?? tests/integration/sports-pregame-restart.test.mjs
?? tests/integration/sports-reconciliation-restore.test.mjs
```

WP007 changes only (first five extend inherited paths, remaining seven new):

- `apps/pages/src/pages/sports/AccuracyCenter.tsx`
- `apps/worker/src/routes/bemax-commands.ts`
- `apps/worker/src/sports-reconciliation.ts`
- `apps/worker/src/sports-pregame.ts`
- `services/sports-accuracy/history.ts`
- `apps/worker/src/sports-scan.ts`
- `apps/worker/test/sports-scan.fixture.ts`
- `apps/worker/test/sports-scan.test.ts`
- `tests/integration/sports-scan-restore.test.mjs`
- `docs/architecture/audits/MAX-SPORTS-WP007-IMPLEMENTATION-REPORT.md`
- `docs/architecture/audits/MAX-SPORTS-WP007-TEST-EVIDENCE.md`
- `docs/architecture/audits/MAX-SPORTS-WP007-GAP-REGISTER.md`

## Consistency and bounded work

The test harness installs scanSchema with installScanFixture after local migrations. No production migration. Eleven underlying WP006 source tables have insert/update/delete triggers incrementing scan_clock; the current accuracy view derives from guarded sources. A run UUID names a database-local generation and wp006-canonical-v1/scan-v1 protocol. A foreign-key preflight rejects broken imports. No long transaction or snapshot API is assumed. Every successful checkpoint write compares the old checksum and checks the captured generation in a database trigger. A committed source change, including a correction or audit event, invalidates the run; retry with a new run ID. Even a change reverted by later DML invalidates. A mutation inside a failed publication batch rolls back with it. Published pages retain their earlier boundary.

Scan versions, unlinked assessments, predictions without versions, then results without versions, in WP006 collection and ID order. Foreign keys and unique links exclude additional dangling roots in supported databases. Seek past the last ID, fetch one lookahead and advance empty stages without publishing. Page size 1–16. Read scoped dependencies with a 257th sentinel per relation, including capped history reads. Fail rather than truncate above 256 or 128 staged pages. WP006 reconcileInventory classifies selected roots; the original quiescent control remains available. No full-table array is required for scanning. Bounds are row counts, not byte or SQL engine work guarantees. Preflight, joins, views and sorts can still examine many rows.

## Resume and publication

Canonical SHA-256 covers run identity, algorithm, generation, stage, cursor, size, totals, status, previous token and page chain head. Each D1 batch conditionally inserts its immutable page and advances the matching checkpoint together. Immediate duplicate tokens return the current step; older or foreign continuations fail. Interrupted work resumes from the stored cursor. A crash without an explicit pause leaves pending/running work resumable. Completed means scanned only. Finalization streams the canonical WP006 digest one page at a time, checking chain and counts, then atomically inserts a unique receipt and advances to published. Exactly once means one accepted database receipt per UUID, not once-only delivery or cross-database deduplication. Terminal failure has no accepted report. Hashes detect accidental corruption, not privileged rewriting.

## Synthetic expansion and consumers

The original mixed fixture includes both missing and stale observations, two legacy predictions, broken references, conflicts, bad hashes and two corrections. Add 4, 16 and 64 games in groups of four to span short, multi-page and tenfold source growth. Each adds a seeded synthetic forecast with two sources, replay, abstention, settlement and grade; every fourth adds a confirmed correction via the existing fixture Governor path. IDs and event times generated by the existing services remain genuine local values. Composition, seeds and counts repeat; digest comparisons use identical persisted inputs.

|Extra games|Source rows|Findings|Pages|Peak / configured|Checkpoints|Resumes|Worker ms|Wall ms|Page bytes|Blocked|
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|0|124|12|3|8 / 8|8|1|82|91|11262|7|
|4|195|20|3|8 / 8|8|1|132|141|17054|7|
|16|408|44|7|8 / 8|12|1|239|247|34479|7|
|64|1260|140|19|8 / 8|24|1|774|782|104367|7|

One local sample each, zero failed scans and zero discarded roots in this series. Blocked findings are retained. Source totals include all 18 sports and command tables, including ancillary governance rows; processing counts are distinct reconciliation roots, not physical SQL reads. Checkpoints count durable transitions including creation, pause, empty stage advances and publication. Worker elapsed time includes pause/resume and digest; Node wall includes measurement queries and dispatch, excluding seeding. Bytes sum canonical page arrays only. Peak heap, CPU, billing, physical reads, hosted query ceilings and production capacity were not measured. No local D1 limit error observed in these four runs.

Only the injected private adapter accepts the paged BEEMAX read. Operator denied, Governor receives 409 before publication, and published reads are audited. No recovery authority added. Accuracy Center hides all five nonpublished states and labels the published synthetic page as historical. The original no-status WP006 view remains compatible. See test evidence for SSR, Chromium, concurrency and restore checks. No general Portal connection to a live scanner was enabled.
