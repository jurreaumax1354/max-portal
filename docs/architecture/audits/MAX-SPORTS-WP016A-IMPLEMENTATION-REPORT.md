<!-- coderabbit-ai-generated:v1 -->

# WP016 · A · Structural evidence qualification

**PASS · bounded pressure comparison.** `services/sports-data/nfl-qualification.ts` supplies `nfl-pressure-dependency-v1`. `nfl-timeline.ts` binds it to unchanged WP015 entries. The isolated adapter re-reads the exact geometry snapshot, prior catalog bodies and SICM receipts. Browser reconstruction checks geometry and catalog hashes and identity against frozen entries. No drive IDs exist in this play schema. Possession never substitutes for drive.

## Grain and eligibility

Each frame identifies target game, focal and opposing team, dossier, earliest prior date through cutoff, evidence/normalization/geometry/matching and SICM versions. One link carries canonical prior game, measured team and prior opponent, game date, publication/observation/ingestion, packet ID/reference/digest, play ID/hash, unit, eligible measures, drive/possession and pressure outcome or exclusion reason. UTC bounds inclusive: frame cutoff inside requested range, game inside both ranges, all source times no later than that frame's cutoff. Rejected links and out-of-range snapshots have separate reason records; out-of-window values never enter rates. WP015 still owns the original snapshot exclusions.

Game + play is the deduplication key, game + supplied cluster ID is the cluster key. Repeated hash alone is a warning, not proof of identical plays. Repeated packet, source, digest, play, cross-measure use, shared games/rivals, repeated target opponents and intersecting intervals retain supporting references. Removal records identify duplicate occurrences. A canonical SHA-256 covers version, bounds, membership, warnings, results and exclusions, sorted by dossier with original link order preserved.

## Predicates in precedence order

|Status|Rule|
|---|---|
|UNASSESSABLE|Invalid times, conflicted identity, mixed focal teams, conflicting play or source records.|
|INSUFFICIENT_IDENTITY|Required identity, version or source key absent.|
|INCOMPATIBLE_EVIDENCE_VERSION|Distinct measurement/qualification input version tuples.|
|INSUFFICIENT_COVERAGE|Unresolved pressure, missing unit in a frame or no usable four-unit comparison.|
|DEPENDENT_EVIDENCE|Repeated canonical play, shared prior game across frames or repeated target.|
|INSUFFICIENT_COVERAGE|Fewer than two distinct targets or prior games for a cross-game comparison. Single-game rates are descriptive only.|
|QUALIFIED_WITH_DEPENDENCY_WARNING|Remaining overlap, reuse, clustering or unknown cluster flags.|
|QUALIFIED_FOR_RESEARCH_COMPARISON|None of the above detected; no claim of independence.|

## Estimands and results

Rate per unit = pressure events / known eligible opportunities. Contrast focal defense minus opposing defense and opposing offense minus focal offense separately. Raw retains multiplicity. Adjusted retains one compatible canonical play. Equal drive, possession and prior rival methods average within each unit/group then average group rates; unknown membership withholds that method. No composite direction. Impact is unavailable for missing comparisons, disappearance at zero, reversal on sign change, weakening on smaller same-sign magnitude, emergence from zero or otherwise consistent (1e-12 rounding tolerance).

North: six prior games against six prior opponents, three target opponents, 96 eligible plays, 96 unique, 24 known possessions, 96 unknown drives. Both gaps: pooled and deduplicated 50.0 percentage points, equal possession 42.9, equal prior opponent 47.8. Drive adjustment withheld. Narrowing from all three to the last two selected targets removes 24 plays and retains four prior games. Full 2098-12-30 through 2099-01-15 16:00 UTC, recent starts 2099-01-06. Both carry dependency warnings. WP015 matched support 24 → 18; defense gap 50.0 → 55.6 points, but ROBUST_ACROSS_GAMES becomes INSUFFICIENT_MULTI_GAME_SUPPORT. Full masked support 21. Do not treat overlapping windows as replication.

Synthetic offline research only. WP013 unrecovered continuation: **NOT ASSESSED**.

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
