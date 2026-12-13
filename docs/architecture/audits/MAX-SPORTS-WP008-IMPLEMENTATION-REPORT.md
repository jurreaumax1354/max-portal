<!-- coderabbit-ai-generated:v1 -->

# WP008 · Contention, resource budgets and retention

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

**Local PASS.** The synthetic suite shows bounded retries, rejection of oversized histories, and restoration of protected records. No production policy is active. No remote database, deployment, external provider, scheduling, commercial action, historical repair, commit, push or PR.

## Provenance

Origin `https://github.com/jurreaumax1354/max-portal.git`. Inspected WP003–007 implementation, test and gap documents (15 files), WP006 classifier and backup helper, WP007 scan implementation, fixture, unit and persistent tests, D1 guard and audit contracts and package scripts. The latest applicable 31 predecessor fingerprints matched. All 44 inherited files are preserved byte for byte. Initial 6 modified, 38 untracked, zero staged; final 6 modified, 45 untracked, zero staged. Latest migration remains `0054_sports_pregame_evidence.sql`, SHA-256 `1c47ee1efb1d4dc134082e1ec2601fa0ee673e09194bf536e4b62b940d40b7fe`. No migration added.

### WP008 additions

- `apps/worker/src/sports-scan-policy.ts`
- `apps/worker/test/sports-budget.fixture.ts`
- `apps/worker/test/sports-budget.test.ts`
- `tests/integration/sports-retention-restore.test.mjs`
- `docs/architecture/audits/MAX-SPORTS-WP008-IMPLEMENTATION-REPORT.md`
- `docs/architecture/audits/MAX-SPORTS-WP008-TEST-EVIDENCE.md`
- `docs/architecture/audits/MAX-SPORTS-WP008-GAP-REGISTER.md`

### Inherited Git inventory (M unstaged; ?? untracked)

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
?? apps/worker/src/sports-scan.ts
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
?? services/sports-accuracy/history.ts
?? services/sports-accuracy/projection.ts
?? services/sports-data/baseline.ts
?? tests/integration/sports-history-restart.test.mjs
?? tests/integration/sports-local-backup.mjs
?? tests/integration/sports-pregame-restart.test.mjs
?? tests/integration/sports-reconciliation-restore.test.mjs
?? tests/integration/sports-scan-restore.test.mjs
```

## Consistency and retry

The opt-in local policy calls WP007 startScan and advanceScan. No new classifier, route, live binding or scheduler. A generation mismatch invalidates the attempt even if rows return to their original values. Each invocation allows one initial boundary and two retries with new UUIDs and boundaries, only for terminal source changes. Three such failures produce an immutable abandonment record containing ordered IDs, generations and checkpoint hashes. The retry cap is local to the invocation. A new invocation is a new job. Overflow stops immediately. Unknown errors propagate; use the existing checkpoint/receipt for interrupted requests rather than automatically submitting a new job.

Three simultaneous jobs under 100 independent insert/update/delete transactions plus deterministic interleavings exhausted nine distinct attempts with zero receipts. A separate run invalidated twice just before publication and matched the WP006 digest on its third stable attempt. Injected changes inside each page and publication batch rolled back. Two Governor-confirmed proposals for the same predecessor returned 200 and 409. Both in-flight scans failed safely, and a fresh report retained all seven blocked records.

## Retention contract

Only the disposable fixture installs retentionSchema by D1 batch after installScanFixture. No age threshold. The policy is internal to local tests; no customer, Operator or BEEMAX cleanup command exists. Existing Governor confirmation remains required for corrections.

|State|Policy|
|---|---|
|Pending, running, paused/interrupted|Keep checkpoint and all pages. Idle time never implies abandonment.|
|Completed but unpublished|Keep for verified finalization. No accepted receipt yet.|
|Published|Preserve original receipt, checkpoint, page chain and findings.|
|Failed with pages, damage or overflow|Keep for review. No automatic recovery.|
|Abandoned retry group|Preserve ordered audit record and every staged finding.|
|Terminal source change with zero pages and no receipt|Explicit local compaction only. Match ID and checksum, atomically record boundary, reason, algorithm and checksum and delete only that failed checkpoint. A trigger rejects protected deletion. Repeated retirement returns false.|
|Sports evidence, correction lineage, command and authorization records|Never cleanup targets.|

## Measurements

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

## Recovery and limitations

Cold barriers between writes preserve a stale in-flight run and abandoned group, then a second restore preserves compacted state, pending, running, interrupted, scanned and published runs. The restored stale scan rejects its old boundary. An original publication request and a repeated cleanup request are idempotent. Receipt uniqueness is per run within a restored database lineage; independent copies have no global arbitration. These experiments do not demonstrate hot filesystem copying, failover across replicas, sustained production load or predictive performance. See test evidence and gap register for exact checks and open decisions.
