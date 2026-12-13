<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS-WP004 — Durable private result and grade history

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. WP004 is an uncommitted working-tree change. Final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2`. Local D1 only. Live forecasting and production release: **NO-GO**.

**PASS for the isolated Worker and D1 scope.** A second Worker reopened the same database, retrieved the full confirmed history, recomputed both grades and replayed the saved receipt. Correcting two prediction versions leaves two observations in accuracy reporting. This verifies storage and accounting, not forecast quality. See [test evidence](MAX-SPORTS-WP004-TEST-EVIDENCE.md) and [remaining gaps](MAX-SPORTS-WP004-GAP-REGISTER.md).

## Provenance and inventory

`git remote -v` identified `https://github.com/jurreaumax1354/max-portal.git` for origin. `git rev-parse HEAD` and `git status -sb -uall` matched the requested branch and revision. HEAD alone does not contain WP003. Its five code/test inputs matched prior work; WP003 reports were in the checkout and WP002 reports in task Outputs. There was no intervening commit. Starting tree: two modified paths (Sports route and accuracy service), six untracked, none staged:

- `apps/worker/src/routes/sports.ts`
- `services/sports-accuracy/service.ts`
- `apps/worker/src/sports-offline.ts`
- `apps/worker/test/sports-offline.test.ts`
- `docs/architecture/audits/MAX-SPORTS-WP003-GAP-REGISTER.md`
- `docs/architecture/audits/MAX-SPORTS-WP003-IMPLEMENTATION-REPORT.md`
- `docs/architecture/audits/MAX-SPORTS-WP003-TEST-EVIDENCE.md`
- `services/sports-data/baseline.ts`

WP004 changed these ten source, schema and test paths plus the three reports. The first four are tracked edits; the Sports route also contains its inherited WP003 work. The other nine paths are new. Final union: five modified, fifteen untracked, none staged. No other changes, commit or push.

- `apps/worker/src/bemax/sports-orchestrator.ts`
- `apps/worker/src/routes/bemax-commands.ts`
- `apps/worker/src/routes/sports.ts`
- `services/sports-v2/telemetry.ts`
- `apps/worker/d1/migrations/0053_sports_grade_history.sql`
- `apps/worker/test/sports-history.fixture.ts`
- `apps/worker/test/sports-history.test.ts`
- `services/sports-accuracy/history.ts`
- `services/sports-accuracy/projection.ts`
- `tests/integration/sports-history-restart.test.mjs`
- `docs/architecture/audits/MAX-SPORTS-WP004-IMPLEMENTATION-REPORT.md`
- `docs/architecture/audits/MAX-SPORTS-WP004-TEST-EVIDENCE.md`
- `docs/architecture/audits/MAX-SPORTS-WP004-GAP-REGISTER.md`

## Persistence and reconciliation

0053 follows the BEEMAX proposal/event schema (0042), Sports catalog (0043), unique accuracy per prediction version (0044), CLV enrichment (0045) and immutable snapshots/governance (0047). It adds tables, indexes, guards, audit triggers and views. It neither replaces primary keys nor implicitly imports rows. It was applied only in local tests. Imported original metric updates are rejected; CLV enrichment remains available. Ordinary `SportsAccuracyService.settleGame` still inserts an initial grade once. Explicit reconciliation is required before a game can be corrected.

`backfillGrades(db, gameId)` returns game, original IDs, count and disposition. It checks final scores, team and prediction identity, version inputs, interpretable spreads, settlement timestamps and complete pregame version coverage. Duplicate version IDs are rejected by the existing unique constraint; a defensive scan also handles duplicate input. Empty, mixed, conflicting or incomplete sets are not silently repaired. An accepted batch adds `legacy:<game>` and copies metrics and original settlement times. Creation time records import time, source identifies `sports_accuracy`, and unknown approvals remain null. Reruns recognize an existing import. The governance log records accepted revisions. The caller receives reconciliation results; there is no bulk job or persistent queue of rejected rows.

`sports_result_revisions` has unique game/revision, unique predecessor and same-game parentage. `sports_grade_revisions` keys each grade by result and prediction version, links its predecessor for that version and points to the original accuracy ID. Update/delete guards protect both histories. `sports_current_results` selects the chain tip; `sports_accuracy_current` starts from one legacy row per version, substitutes current metrics and scores, and retains unconverted rows. Current settlement time reflects the accepted grade time, which can change recent-window ordering. Catalog scores remain the original feed values. Direct legacy readers still see original grades.

## Authority and atomicity

The local harness injects the Sports adapter into the existing BEEMAX commands handler. Ordinary Worker wiring omits it. No new public route or permission exists. `show sports grades <game>` returns historical grades, including original, ordered history, current, corrected flag, simulation linkage and confirmation provenance. `correct sports result <game> <previous> <replacement> <home>-<away> <source> <reason>` previews a five-minute proposal. The proposing Governor must explicitly confirm it. WP003’s disposable assessment fixture is not imported. The durable workflow targets real schema prediction versions using the same WP003 `gradePrediction` calculation and normalized handicap.

Execution rechecks the input hash and complete grading plan. A single D1 batch claims the proposal, records confirmation, appends the result and version grades, saves the completed receipt and logs completion. The SQL guard checks actor, proposal, confirmation, target and replacement fields. The proposal ID is the retry key. Stale targets cannot branch; completed requests replay their original receipt. Source is an actor-supplied reference, not proof of authenticity. BEEMAX orchestrates; MAX-SPORTS owns grading. Portal-OS1 oversight remains required.

## Consumers and recovery

Portal accuracy (global, team, model), operations, BEEMAX accuracy and v2 telemetry read current values when the view exists and support older schemas. Prediction history stays separate. Only the private adapter exposes correction detail. Local tests preserved source rows, rolled back failed writes and reopened D1 after disposing the Worker without reseeding. No Marketplace integration, browser rendering, hosted identity, remote D1, production migration, real result validation, or live ingestion was exercised. The local fixture size does not validate production batch capacity or disaster recovery.
