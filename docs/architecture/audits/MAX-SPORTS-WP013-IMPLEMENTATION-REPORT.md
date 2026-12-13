<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d66ffb9315010b41c59099b1f3e135b5da314fb4c3b92616f4198952ef2354c5 -->

# WP013 — NFL matchup geometry from play evidence

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

**Local PASS for the visible directive through section 5.** The supplied text ends at the minimum-sample policy instruction. Synthetic algorithm and rendering demonstration only. No predictive validity, approval, live feed, commercial activation, remote D1, deployment, commit, push or PR.

## Baseline and integration

Origin `https://github.com/jurreaumax1354/max-portal.git`. Start 6 modified / 70 untracked / 0 staged. End 7 modified / 79 untracked / 0 staged. 76 inherited paths including 30 WP003–012 audit files preserved byte for byte; WP012 manifest and report copies verified. Only existing file edited: GameCenter.tsx (clean at start). Six source/test additions and these three documents.

The 0043 sports_play_events schema has game, sequence, period, clock, description, score and creation fields. No qualifying local play dataset, writer or catalog ingestion for rush/block opportunities was found in the checkout. `services/sports-data/providers/nfl.ts` and `repository.ts` ingest catalog records, injuries and standings, not these classifications. No inference from descriptions, staff notes or current roster. No real dataset validation. No schema change: use `apps/worker/src/sports-matchup.ts` WP011 stat packets and existing event receipts. The latest migration remains 0056. No production route or permission changes.

## Evidence and normalized contract

`analyzeGeometry` accepts a frozen WP011 ID for a synthetic NFL game with both identities confirmed. Packet field `nfl-plays:<prior game ID>` must agree with the prior catalog receipt, league, participant and original canonical JSON SHA-256. Prior game must start before its recorded end and end no later than publication. Receipt must be known by ingestion. Only reported/confirmed fixture packets selected under WP011 are eligible. Same-target and direct prior head-to-head packets are rejected to prevent counting shared samples as independent. Duplicated game/play keys fail closed. No silent deduplication. WP011 exclusions retain original IDs, hashes and reasons. Unsupported quality and unresolved conflicts suppress alignment. This research contract assumes trusted fixture timestamps; it does not verify provider authenticity or historical schedule completeness.

The report retains the target game, ordered team/opponent directions, snapshot ID and hash, cutoff, selection policy, normalization and analysis version. Each packet links provider, event, reference, quality, validity, publication, observation, ingestion, receipt and raw hash. Each sample links its prior game, original play ID, packet ID, composite source locator and individual normalized SHA-256. Source identity and time apply to the whole packet. No separate per-play publication time is asserted.

- Recorded fields: possession, quarter, clock, down, distance, yards to goal, offense/defense, scores before and after in offense/defense order, yards and outcome. Only synthetic assertions in this drill.
- Reported classifications: play type, penalty/nullification, rush/block eligibility, pressure, sack, QB disruption, turnover, formation, offensive personnel, defensive alignment, substitution and injury references. Null is unknown. No intent, role or pressure inferred from a sack. Explosive indicator is derived from recorded yards; no independent provider explosive tag assumed.
- Derived measurements: per-metric event and eligible play IDs, exclusions, numerator, denominator, observed fraction, coverage and exact down/distance/offense-leading/tied/trailing strata. Unknown context has its own label. No silent default score or rate. Context tables expose variation; aggregate comparisons are not adjusted for case mix.

## nfl-exposure-v1

Exclude nullified plays (no standing outcome), all penalty snaps (enforcement not modeled), kneels/spikes (clock management), special teams (different phase) and unknown validity. Unknown flags are not negatives. Each exclusion records a reason in evaluation order. Only pass/run scrimmage plays remain. For pressure, sacks and disruption require a pass and explicit rush opportunity on defense or explicit blocking opportunity on offense. The respective event must be known. Explosives use runs/passes with measured yards, 20 or more per WP012's research convention. Turnovers use scrimmage plays with known turnover flag, not possessions or pass opportunities. No attribution of forced turnovers. Rate = observed events / eligible classified opportunities; zero denominator gives null. Missing exposure/outcome marks incomplete or no exposure. No minimum sample threshold, significance test, odds, weights or predictive score. Sample sufficiency always NOT_ESTABLISHED.

For X defense against Y offense, compare X generated and Y conceded rates separately with Y generated and X conceded. Only two strictly higher comparisons indicate high alignment; ties or disagreement yield no favored side. Pressure, sacks, disruption and turnovers point toward defense; explosive concessions paired with production point toward offense. Missing exposure withholds comparison. These are descriptive overlaps, not causal or net advantages. There is no aggregate winner. Equal sacks (2) on 10 versus 50 opportunities give 20% versus 4%; without opponent exposure the comparison remains unavailable. A second control holds sack counts constant but pairs stronger pressure with better protection: no aligned edge.

`matchupInputs` links MG to included packet IDs. Optional `sicmViews` verification requires the same snapshot. No substitution for WP012 quarter predicates or change to CI. MAX-SIM and MAX-PREDICT receive digest references only; abstention remains. `apps/worker/src/routes/sports.ts` and neutral-baseline-v1 stay untouched. Private Game Center accepts an explicit research projection; ordinary catalog rendering remains the default. SSR preview uses synthetic data without live hooks. No network loader for the research projection, no new production API. Reports recompute from immutable snapshots; no new persistent result ledger.

## Changed paths and tested SHA-256

```text
885f7b4f24fc0afa5a68dcc4a47c4a98f2ff04999bba99b65749e74e87dbf20c  apps/worker/src/sports-geometry.ts
4cd598abd11ad1ceaf6b843f1e693632c395aa563f082e684f4c4b8a8b66a4f0  services/sports-data/nfl-geometry.ts
6ca625e429a8c49720bb3bfefaf6fbcc8bcbdb0567b01a622691c03be6f98c38  apps/worker/test/sports-geometry.fixture.ts
c2e675e5b31f794bef8d840dd4f15f185e8e13e482fce532c8a28e8ce6bc86c9  apps/worker/test/sports-geometry.test.ts
dc6de1addafcaf1bb1dc29265feefc9e89a83389ee917cbfb296254a967c3c44  apps/pages/src/pages/sports/GameCenter.tsx
2fa30fa9cb2481ae9ef49cca717b58e411f514f8bc91c9075f29ba8384f4f745  apps/pages/src/pages/sports/GeometryReview.tsx
a82fe8f2ad9fe63027d02c121d21362b6c558284db223cc9506d4796a70e68b9  tests/integration/sports-geometry-restore.test.mjs
docs/architecture/audits/MAX-SPORTS-WP013-IMPLEMENTATION-REPORT.md
docs/architecture/audits/MAX-SPORTS-WP013-TEST-EVIDENCE.md
docs/architecture/audits/MAX-SPORTS-WP013-GAP-REGISTER.md
```

[Verification](MAX-SPORTS-WP013-TEST-EVIDENCE.md) · [Gaps](MAX-SPORTS-WP013-GAP-REGISTER.md)


<!-- /coderabbit-ai-generated:v1 -->
