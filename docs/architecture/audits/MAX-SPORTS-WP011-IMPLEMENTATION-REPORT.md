<!-- coderabbit-ai-generated:v1 -->

# WP011 — Canonical game identity and as-of matchup evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

**PASS — private offline implementation.** The result is a reproducible evidence input. No forecast is generated. Origin `https://github.com/jurreaumax1354/max-portal.git`. Starting 6 modified, 53 untracked, 0 staged. Final 6 modified, 61 untracked, 0 staged. All 59 prior files preserved byte for byte. Eight additions only. No commit, push, PR or production action.

## Reconnaissance and decision

Reviewed 24 WP003–010 audits, including WP009 limits/receipts and WP010 architecture, matrix and roadmap. Inspected `services/sports-data/providers/{nfl,nba,mlb,nhl}.ts`, `types.ts`, `repository.ts`, `sicm.ts`, `baseline.ts`, `apps/worker/src/scheduled.ts`, `routes/sports.ts`, `sports-pregame.ts`, `sports-reconciliation.ts`, `sports-scan.ts`, `sports-bytes.ts`, sports accuracy history and the existing Worker tests, cold backup, Game Center and useSports consumers. The normalized writer upserts current facts. NFL and NBA namespace source IDs, MLB and NHL also partition by sport. `scripts/capture-nfl-readiness.mjs` research labels are not identity authority. Existing injury report/update fields do not establish ingestion and public availability. Never derive history from today's roster or postgame staff notes.

54 migration files on entry, including 0038, 0043–47, 0053 grades and 0054 frozen assessments. No pre-existing Worker Wrangler D1 state directory observed; no assumption about deployed migrations. WP005 requires a decision, whereas identity and observations precede it. 0055 adds a journal upstream of WP005, reusing its canonical serializer, Worker SHA-256 and WP009 budgets. Neither scheduled ingestion nor routes are activated by this change.

## Identity and mapping

`mapEvent` takes a normalized catalog tuple and explicit source envelope. The existing `sports_games.id` remains the canonical key. A private caller enrolls a specific existing catalog game after matching league, season, ordered teams and UTC start. Enrollment also freezes phase, round, leg, neutral flag, venue and scheduling source. Unknown events never create games. Use a league-qualified provider namespace where external IDs are not globally unique. Participants must already be canonical IDs. No name similarity or numeric confidence.

|League|Required scheduling distinctions|
|---|---|
|NFL|Season, phase, week or playoff round, designated sides, start; preserve the event through postponement.|
|NBA|Separate repeated opponents by tipoff, phase, tournament round or series leg.|
|MLB|Supply explicit game number for doubleheaders and separate starts; do not infer game number from ordering.|
|NHL|Separate regular season, playoffs and series games by round, leg and start.|

All four require explicit round and leg labels. Neutral games need a known matching venue for automatic cross-provider binding. New aliases require a unique exact original slot, same venue, scheduled status, different provider and no recorded schedule drift. Later aliases after drift remain candidates. Anchor and deterministic receipts establish bindings; exact retries return the original receipt. Established IDs keep historical revisions. Participant/phase/leg conflicts or a move onto another registered slot are recorded unbound. Nonexact same-pair observations retain candidate IDs; no known pair means unresolved. Unique partial indexes fence duplicate anchors, provider-event roots and multiple event roots per provider/game. A race loser may need to retry; no last-writer override. `sports_provider_history` supplies first/latest observed times across accepted receipts. Review has no automatic promotion, manual rebind API or implied approval. Any future override requires separate authority, prior receipt, actor and reason.

## As-of contract

`observe` binds provider/event, game and participating team to a receipt. Store reference, canonical original JSON SHA-256, normalized field/value, optional player, quality, publication/observation/ingestion times, optional validity window and observation-v1. Categories: team, affiliation, roster, injury, lineup, availability, stat and form. Confirmed, reported, projected and derived remain distinct. Missing and conflicting facts are not inputs. The fixture supplies timestamps explicitly; raw source retention is by reference and hash, not an assertion of provider authenticity.

`freezeMatchup` reads one ordered D1 statement. Known means canonical UTC millisecond timestamps satisfying publication ≤ observation ≤ ingestion ≤ cutoff, including the source receipt. No timestamp substitution. Require known catalog enrollment and the latest eligible scheduling authority publication, reject conflicting schedule ties, postponement and cutoff at/after kickoff. Validity is [from, until). By team/player/category/field select the latest available publication per provider before rejecting expired or withdrawn revisions. Different current values are excluded as conflicts. `as-of-v1` retains labeled nonconfirmed facts; `confirmed-only-v1` excludes them. Later facts can change the exclusion ledger and therefore the new digest without entering the earlier input. The prior snapshot remains accessible by ID.

WP005 canonical SHA-256 over the snapshot body identifies game, selected schedule and receipt, cutoff, policy, matchup-v1 normalization, included observations with hashes, exclusions with hashes and reasons, and missing teams. Only confirmed identities matching both participants can reach `team-identities-only`; otherwise incomplete, and **always abstain**. `readMatchup` verifies the stored digest. `matchupInputs` binds TI, PS, FR, MG, CP and CSP only to included observation IDs; empty means unmeasured. No score or weight supplied. CI = TI + PS + (5 - FR) + MG + (5 - CP) + CSP. MAX-SIM and MAX-PREDICT receive a versioned reference contract, with no wiring into neutral-baseline-v1 or fixed confidence. Historical grades and reconciliation remain independent.

## Persistence and recovery

0055 adds sports_event_log, sports_matchup_observations, sports_matchup_snapshots and the history view. Foreign keys, game/time indexes, immutable update/delete and replacement guards, content keys and a composite receipt/game reference protect history. Bound raw and normalized payloads individually to 32 KiB, request/record/snapshot to 64 KiB, schedule metadata to 8 KiB, candidate lookup to 32 and combined snapshot sources to 256 and 512 KiB. Reject overflow. No scan algorithm or existing migration changed. Apply only through disposable tests. For failed upgrades discard the candidate and reopen the verified pre-upgrade copy; do not drop history or restore over a live database.

## Eight new paths (source SHA-256 and documents)

```text
211bc6a27996cfb50c898d5e8d6965babb96e60f05d6898426298dfda4b84d18  apps/worker/d1/migrations/0055_sports_matchup.sql
c41fde9f924eff32828f29879b07cecb57c788af775d0363a7a624853c84c4ad  apps/worker/src/sports-matchup.ts
a8862fc679d969a5183b57d203d4c90ddd24384e2b39e2c556e9153590adc2b9  apps/worker/test/sports-matchup.fixture.ts
ff08f07cd2cb46ac64833830b1d86c9ba0b4a1adc1bed3a32f19dbd35fbcd474  apps/worker/test/sports-matchup.test.ts
100bf54a358fb01d779cf3104f1c6416ea50d9da5007a07145041762c9d9755d  tests/integration/sports-matchup-restore.test.mjs
docs/architecture/audits/MAX-SPORTS-WP011-IMPLEMENTATION-REPORT.md
docs/architecture/audits/MAX-SPORTS-WP011-TEST-EVIDENCE.md
docs/architecture/audits/MAX-SPORTS-WP011-GAP-REGISTER.md
```

## Starting inventory (unchanged at handoff)

```text
 M apps/pages/src/pages/sports/AccuracyCenter.tsx
 M apps/worker/src/bemax/sports-orchestrator.ts
 M apps/worker/src/routes/bemax-commands.ts
 M apps/worker/src/routes/sports.ts
 M services/sports-accuracy/service.ts
 M services/sports-v2/telemetry.ts
?? apps/worker/d1/migrations/0053_sports_grade_history.sql
?? apps/worker/d1/migrations/0054_sports_pregame_evidence.sql
?? apps/worker/src/sports-bytes.ts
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
