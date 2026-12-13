<!-- coderabbit-ai-generated:v1 -->

# WP012 — Versioned SICM-001 evidence assessments

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

**PASS for the isolated research engine.** All six ordinal proxies are implemented and reproducible on synthetic NFL observations. None is approved, calibrated or validated. No inference about a real team or forecast follows. No production service, deployment, provider, scheduling, Marketplace or billing action. No staging, commit, push or PR.

## Repository and existing contracts

Origin `https://github.com/jurreaumax1354/max-portal.git`. Initial 6 modified, 61 untracked, zero staged. Final 6 modified, 70 untracked, zero staged. All 67 inherited paths unchanged. All 42 most recent reported file hashes matched, as did WP011 document and source checks. 27 audit documents WP003–011 inspected. Existing Worker migration inventory ended at 0055. No operational database inspection.

- `services/sports-data/repository.ts` updates the catalog. `apps/worker/src/sports-matchup.ts` instead supplies frozen WP011 snapshots, including game and schedule, identity completeness, and known-at-cutoff observations. NFL has existing normalized provider, synthetic identities, schedule and restart fixtures. Other leagues are not assigned these meanings.
- `services/sports-data/sicm.ts` and `tests/unit/sicm-readiness.spec.ts` establish arithmetic, not measurement. The new research module enforces integer range and evidence eligibility before calling that unchanged function. `services/sports-data/baseline.ts` and `apps/worker/src/routes/sports.ts` retain existing simulation, fixed confidence and prediction behavior.
- `apps/worker/src/sports-offline.ts`, `sports-pregame.ts`, `sports-reconciliation.ts`, `sports-scan.ts`, `sports-scan-policy.ts`, `sports-bytes.ts` and `services/sports-accuracy/history.ts` retain existing decision, replay, scan, retry and correction contracts. BEEMAX confirmation in `apps/worker/src/routes/bemax-commands.ts` authorizes scoped actions such as grade correction; it is not approval of a scientific specification.

## NFL research specification: sicm-panel-1

**Observation unit.** Two team-level fields per dimension, each a named panel from a completed prior game. Use four explicit booleans (first, second, third, fourth regulation quarter), no overtime or implicit false. A data preparer must select a comparable prior contest before assessment, verify qualifying opportunities, preserve the prior game ID, end time and source references, and omit unsupported panels. Same-team pairs require the same prior contest and end time. Matchup pairs align quarter ordinals from each team's own history; they are analogies, not a joint event. Panel selection, tagging and comparability are research assumptions supplied by synthetic fixtures, not inferred from raw play logs.

**Cutoffs and minimum for every row.** Both confirmed participant identities, exact game and participant roles, a WP011 eligible NFL fixture schedule, and both complete non-player panels of the indicated category. Require earlier game distinct from target, end ≤ publication ≤ observation ≤ ingestion ≤ cutoff < scheduled kickoff, per WP011 plus the panel end check. Respect the frozen validity window and exclusions. Only `fixture://` references in this private interface. `nfl-panel-v1` admits confirmed and reported panels; `nfl-panel-v2` requires confirmed. Projected, derived, missing and disputed observations cannot supply a score. Quality is a supplied tag, not proof of truth.

**Scale for every row.** Count the quarters satisfying the named predicate, once per quarter regardless of corroboration. Score = 1 + count. 1 = observed in none of four; 2 = one; 3 = two; 4 = three; 5 = all four. These are ordinal research labels, not frequencies for a future event. A 1 requires four observed non-matches; absence of data is never a non-match. High FR and CP are adverse. No extra weights or population thresholds.

|Dimension and category|Observable inputs and exact positive predicate|Meaning of 1 / 2 / 3 / 4 / 5|Scope, exclusions and confounders|
|---|---|---|---|
|TI Team Identity · form|Compare documented opening offensive snap plan `plannedPass` to `executedPass`; pass/pass and run/run match. Require a known plan and a classified snap.|0 / 1 / 2 / 3 / 4 quarters of plan adherence|Offensive tactical consistency only. Score, defense and personnel drive audibles. Excludes reputation, wins, full defensive identity and roster fit.|
|PS Pressure Stability · stat|Last third down of each quarter: `lateThirdDownConverted` true with `lateThirdDownTurnover` false. No attempt means unknown.|0 / 1 / 2 / 3 / 4 clean conversions|Situational execution, not emotion or proof of high leverage. Distance, field position, clock and coaching confound; no adjustment inferred.|
|FR Fragmentation Risk · lineup|Designated starting left tackle absent and replacement changed within quarter: `starterAbsent` AND `replacementChanged`.|0 / 1 / 2 / 3 / 4 disrupted quarters|Observed role discontinuity only. Rotation, rest or injury may explain it. Does not measure cause, single-player dependence or prospective failure.|
|MG Matchup Geometry · stat|Team defense recorded a sack `generatedPressure` AND actual opponent allowed a sack `allowedPressure` in corresponding quarters.|0 / 1 / 2 / 3 / 4 pressure overlaps|Directional team versus opponent. Sack opportunities, protection, tempo, venue, rest and schedule differ. No universal team strength or physical advantage inferred.|
|CP Collapse Probability · form|Team turnover on a trailing drive `trailingDriveTurnover` AND actual opponent forced a turnover while ahead `forcedTurnoverWhileLeading`.|0 / 1 / 2 / 3 / 4 vulnerability overlaps|Adverse-state instability proxy. Require exposure to the specified states. Score effects and rare events confound. No probability, favorite or market label.|
|CSP Coherence Spike Potential · stat|Team produced more 20+ yard offensive plays than in the preceding game's same quarter `improvedExplosivePlays` AND actual opponent allowed a 20+ yard play `allowedExplosivePlay`.|0 / 1 / 2 / 3 / 4 improvement overlaps|Requires a tagged earlier comparison. No inferred underdog, future breakout, lineup benefit or calibrated uplift. Opponent mix, sample selection and regression confound.|

The 20-yard definition is a documented synthetic research convention only. Other than canonical arithmetic and missingness semantics, these football predicates are not transferable without review. Panels encode supplied facts or comparisons; the engine checks structure and timing, not the underlying play-by-play or the veracity of the tags.

**Missingness and conflict.** For each row, absence of usable fields yields UNAVAILABLE; partial, malformed, disallowed-quality or incomplete identity inputs yield INSUFFICIENT_EVIDENCE when relevant evidence exists. WP011 conflicts for a required field or conflicting prior contests for the same team within a pair yield CONFLICTING_EVIDENCE, taking precedence over missingness. Required, missing, rejected, excluded, conflicting and supporting IDs are distinguished. A complete pair yields MEASURED. Unmeasured scores and incomplete CI are null. No partial total. Eligibility requires six measured integer scores 1–5, each with distinct support for both fields. `CI = TI + PS + (5 - FR) + MG + (5 - CP) + CSP`. No alternative weights.

## Versioning, governance and consumers

`assessSicm` accepts only synthetic scope, snapshot ID, team and allowlisted version. It loads the stored snapshot by verified fingerprint, never reselects current inputs, and validates links with WP011 matchupInputs. Excluded conflict metadata is identified by original hash, never substituted into inputs. `readSicm` reconstructs and compares canonical bodies, specification hashes and assessment IDs. The SHA-256 of the canonical measurement is its ID; creation time belongs to the immutable first-insert receipt so repeats cannot change the digest. Both team directions carry league, sport, cutoff, snapshot hash, policy, version and implementation. `sicmViews` supplies MAX-SIM and MAX-PREDICT references with abstention preserved, and Game Center structured predicates, matched quarters, missing facts, exclusions, limitations and next evidence needs. Contract only; no new UI or operational route.

Both immutable versions are RESEARCH. There is no APPROVED entry or operational scoring path. Caller approval flags, supplied scores and operational scope are rejected. Production use would require independent measurement review, reproducible tagging, outcome validation and an explicit Governor decision bound to a specific version and digest. No authority delegated. Retain old implementation readers when adding new versions; incompatible definitions fail closed.

0055 cannot represent multiple specification versions per team/snapshot. Additive 0056 creates `sports_sicm_specs` and `sports_sicm_assessments`, indexed on snapshot/team/version with foreign keys, guarded immutable records and 64 KiB envelopes. D1 batch inserts the specification and matching assessment idempotently. Restore from a verified cold copy to a fresh disposable directory on failure; never roll back by deleting history. No changes to WP003–011 schema or source.

## Exact additions

```text
f3ebc04ba59d081a9b890441a834b38630e4a0f85c22c03ecd2a21702ce91180  apps/worker/d1/migrations/0056_sports_sicm.sql
d9d0d20e1b7555010597d98ce24decde5d7d3a0e4c9e378a5340254a9502f1f2  apps/worker/src/sports-sicm.ts
3995de8f15ff2e31f79ac8dc7f7ffea982c0de65bb104ea80f59dd745ae6e257  apps/worker/test/sports-sicm.fixture.ts
41780f92696ae25c3a8ea0ad806c0dc4d92a2b6568864efef81e8b2977a45899  apps/worker/test/sports-sicm.test.ts
7e8109d2f26842ab53b9eb77a5973b6258f044f9c7ee9a9e00de11f5e1c51b5c  services/sports-data/sicm-research.ts
6922beded10b28a829457fd0f2525b6852c80b4196196f6fd8a15076d97f7b6d  tests/integration/sports-sicm-restore.test.mjs
docs/architecture/audits/MAX-SPORTS-WP012-IMPLEMENTATION-REPORT.md
docs/architecture/audits/MAX-SPORTS-WP012-TEST-EVIDENCE.md
docs/architecture/audits/MAX-SPORTS-WP012-GAP-REGISTER.md
```

See [test evidence](MAX-SPORTS-WP012-TEST-EVIDENCE.md) and [remaining gates](MAX-SPORTS-WP012-GAP-REGISTER.md).

## Starting status, retained verbatim

```text
 M apps/pages/src/pages/sports/AccuracyCenter.tsx
 M apps/worker/src/bemax/sports-orchestrator.ts
 M apps/worker/src/routes/bemax-commands.ts
 M apps/worker/src/routes/sports.ts
 M services/sports-accuracy/service.ts
 M services/sports-v2/telemetry.ts
?? apps/worker/d1/migrations/0053_sports_grade_history.sql
?? apps/worker/d1/migrations/0054_sports_pregame_evidence.sql
?? apps/worker/d1/migrations/0055_sports_matchup.sql
?? apps/worker/src/sports-bytes.ts
?? apps/worker/src/sports-matchup.ts
?? apps/worker/src/sports-offline.ts
?? apps/worker/src/sports-pregame.ts
?? apps/worker/src/sports-reconciliation.ts
?? apps/worker/src/sports-scan-policy.ts
?? apps/worker/src/sports-scan.ts
?? apps/worker/test/sports-budget.fixture.ts
?? apps/worker/test/sports-budget.test.ts
?? apps/worker/test/sports-bytes.test.ts
?? apps/worker/test/sports-history.fixture.ts
?? apps/worker/test/sports-history.test.ts
?? apps/worker/test/sports-matchup.fixture.ts
?? apps/worker/test/sports-matchup.test.ts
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
?? docs/architecture/audits/MAX-SPORTS-WP009-GAP-REGISTER.md
?? docs/architecture/audits/MAX-SPORTS-WP009-IMPLEMENTATION-REPORT.md
?? docs/architecture/audits/MAX-SPORTS-WP009-TEST-EVIDENCE.md
?? docs/architecture/audits/MAX-SPORTS-WP010-ARCHITECTURE-RECONCILIATION.md
?? docs/architecture/audits/MAX-SPORTS-WP010-CAPABILITY-MATRIX.md
?? docs/architecture/audits/MAX-SPORTS-WP010-PREDICTIVE-ROADMAP.md
?? docs/architecture/audits/MAX-SPORTS-WP011-GAP-REGISTER.md
?? docs/architecture/audits/MAX-SPORTS-WP011-IMPLEMENTATION-REPORT.md
?? docs/architecture/audits/MAX-SPORTS-WP011-TEST-EVIDENCE.md
?? services/sports-accuracy/history.ts
?? services/sports-accuracy/projection.ts
?? services/sports-data/baseline.ts
?? tests/integration/sports-history-restart.test.mjs
?? tests/integration/sports-local-backup.mjs
?? tests/integration/sports-matchup-restore.test.mjs
?? tests/integration/sports-pregame-restart.test.mjs
?? tests/integration/sports-reconciliation-restore.test.mjs
?? tests/integration/sports-retention-restore.test.mjs
?? tests/integration/sports-scan-restore.test.mjs
```
