<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS-WP006 — Isolated provenance reconciliation and restore drills

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

**PASS for the isolated synthetic drill.** The fresh restores preserved the original defects as well as valid records. One chain qualified as complete. Seven records require review; none was silently repaired. See [test evidence](MAX-SPORTS-WP006-TEST-EVIDENCE.md) and [remaining gaps](MAX-SPORTS-WP006-GAP-REGISTER.md).

## Baseline and exact WP006 inventory

Origin `https://github.com/jurreaumax1354/max-portal.git`. `git remote -v`, `git rev-parse HEAD`, `git status -sb -uall` and migration inspection matched WP005. The nine WP003–005 reports, evidence files and gap registers describe uncommitted dependencies. All 21 latest code, test and config hashes matched after ordering by package. Start: 5 modified, 23 untracked; end: 6 modified, 31 untracked. Zero staged throughout. The BEEMAX handler already contained WP004/005 work. Changes below extend it and the tracked Accuracy Center, plus eight new paths. No migration beyond 0054, commit or push.

- `apps/worker/src/sports-reconciliation.ts`
- `apps/worker/src/routes/bemax-commands.ts`
- `apps/worker/test/sports-reconciliation.fixture.ts`
- `apps/worker/test/sports-reconciliation.test.ts`
- `tests/integration/sports-local-backup.mjs`
- `tests/integration/sports-reconciliation-restore.test.mjs`
- `apps/pages/src/pages/sports/AccuracyCenter.tsx`
- `docs/architecture/audits/MAX-SPORTS-WP006-IMPLEMENTATION-REPORT.md`
- `docs/architecture/audits/MAX-SPORTS-WP006-TEST-EVIDENCE.md`
- `docs/architecture/audits/MAX-SPORTS-WP006-GAP-REGISTER.md`

## Mixed synthetic history

The fixture uses two games. Two legacy versions have original grades without simulations or assessments. Seven newer versions use WP005's two-source synthetic baseline. One retains a verified receipt, one lacks the receipt, one lacks its original assessment, two have damaged snapshot/output hashes, one has a conflicting game and one has an empty input object. Three additional assessments abstain explicitly, on stale data or on missing data. Test-only damage is introduced in one local batch that restores all guards. No evidence is attached to legacy versions. The second game has an initial 21–7 result and separate Governor-confirmed 3–7 and 24–21 revisions. Both legacy versions and all seven newer versions retain original grades.

## Findings before and after restore

| Exclusive primary status | Before | After |
|---|---:|---:|
| COMPLETE | 1 | 1 |
| LEGACY_NO_EVIDENCE | 2 | 2 |
| ABSTENTION | 3 | 3 |
| INCOMPLETE | 1 | 1 |
| MISSING_REFERENCE | 1 | 1 |
| IDENTITY_CONFLICT | 2 | 2 |
| FINGERPRINT_MISMATCH | 2 | 2 |
| Total | 12 | 12 |

Overlapping diagnostic counts are identical before and after: 2 records with missing references, 2 identity conflicts, 3 fingerprint mismatches, 7 corrected versions, 1 eligible for derived metadata only, 7 blocked for human/Governor review. The empty input object contributes to all three defect counts. Issue precedence is conflict, fingerprint, then missing. One absent assessment is distinguished from two legacy rows by retained simulation linkage. This is a structural classification; absence alone cannot prove historical creation date.

The scan reads a batch of ordered tables and verifies intact chains with the WP005 reader and unchanged simulator. It checks predecessor, original grade, accepted projection, proposal hash, confirmation and completion evidence. Each response carries a timestamp, UUID and stable digest excluding run metadata. No writes occur during reconciliation. The governed command separately audits the read. Missing replay metadata is recomputed in memory only; no receipt, evidence or grade is backfilled. Incomplete or ambiguous history stays inspectable. No correction interface was added.

**Synthetic accounting only:** 23 historical grade rows yield 9 accepted current grades, 9 synthetic hits (fraction 1.0) before and after. Evidence defects do not erase an independently accepted grade. Abstentions never enter the denominator. This does not measure real sports performance.

## Cold backup and acceptance

Repository readiness documentation calls for restore evidence; earlier restart tests reopened the same directory. This test-only workflow disposes Miniflare, copies the private temporary persistence directory twice, hashes every file and binds migration content and expected logical inventory to a manifest. It copies to a new staging directory for each restore. The candidate must match the file list, migration digest, pristine schema, foreign keys, ordered table digests, findings and counts before its path is returned. Failed candidates are discarded. A second fresh restore and a separate reopen validated repeatability. No SQL is replayed into an existing database. The [evidence table](MAX-SPORTS-WP006-TEST-EVIDENCE.md) compares all 18 tables, including 2 proposals, 6 command events and 37 governance entries before subsequent inspection reads.

## Consumers and limits

The test-only BEEMAX adapter supports Governor inspection via `show sports reconciliation`, and existing evidence and grade commands expose the complete trace and corrections. An Operator receives 403; default wiring rejects the new command. The Portal Accuracy Center receives the governed report as a local fixture prop; its rendered view identifies absent evidence, abstentions, findings, historical grades and blocked recovery. Portal API current totals match. No deployed loader or Marketplace integration was added. Cloud Chromium checked the rendered local component, not a hosted session.

This is a quiescent, small, trusted local fixture. The scan uses follow-up reads and is not a concurrent online snapshot. The cold copy is tied to this Miniflare layout, is not authenticated external storage, and is removed after testing. WP003 temporary tables are regression-tested separately; the durable restore target is WP004/005. No production, provider, commercial or release authority follows.
