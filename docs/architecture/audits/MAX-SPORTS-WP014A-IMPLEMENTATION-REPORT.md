<!-- coderabbit-ai-generated:v1 -->

# WP014 · Track A — Foundation and WP013 reconciliation

December 13, 2026 · `jurreaumax1354/max-portal` · `coderabbit/sports-intelligence-dual-track/87d26ef4` · `69b3a6e7887295409012caa3a3a3f42f305cdad4`. Local synthetic research only.

## WP013 acceptance matrix

Source: original user message 826, task `4552b5cc-094c-4299-b97f-5159f687fd62`, current history. The final stored words are “document it as a versioned research policy and test its behavior” in §5; no next message offset. The three WP013 audit files corroborate the truncation. No standalone directive in this checkout. This matrix assesses WP013 as inherited, without credit for WP014. Full intended acceptance **cannot be certified**. No demonstrable violation of a visible mandatory clause was found. A reference handoff does not demonstrate executed scenarios.

Evidence key: I/T/G = adjacent WP013 implementation, test evidence and gap register; P = `services/sports-data/nfl-geometry.ts`; W = `apps/worker/src/sports-geometry.ts`; F = Worker `sports-geometry.test.ts`; R = `tests/integration/sports-geometry-restore.test.mjs`. T records 14 focused tests, one restore/SSR and both TypeScript checks. WP014 reran those suites.

|Visible requirement|Disposition|Basis and limit|
|---|---|---|
|§1.1–2 inventory, WP003–012 baseline and preservation|PASS|I records original HEAD, staged/modified/untracked inventory and inherited paths; T reports preservation checks. Historical scratch manifests were not independently recovered.|
|§1.3 WP012 engine, Worker, matchup snapshots, 0056|PASS|I, W, F bind the earlier assessment to a frozen snapshot; 0056 remains the last migration.|
|§1.4,7,8 inspect providers, repositories, play storage and distinguish actual availability|PASS|I and G identify 0043 fields, catalog adapters and absence of qualified exposure records.|
|§1.5–6 private Game Center, SIM and PREDICT boundaries|PASS|I, W, R: research prop, reference projections, abstention.|
|§2 canonical game, teams/opponents, provider/reference, original hash, quality/confirmation, validity, publication/observation/ingestion|PASS|W links source metadata and packet fingerprint to prior receipt and play hashes; F covers malformed receipts, timelines and quality.|
|§2 as-of semantics, snapshot ID/hash, policy, normalization and no later reconstruction|PASS|W, F, R: frozen WP011 input and separate 30/60-play histories; no mutable roster join.|
|§2 deterministic synthetic fallback, disclosure and no fabricated historical backfill|PASS|Fixture references, synthetic packet checks and explicit G limitations.|
|Actual historical validation|BLOCKED|No trusted licensed play captures or independently verified opportunities. Fallback expressly permitted.|
|§3 play/game/source identity, units, possession, quarter, clock, down, distance, field, before/after score|PASS|P Play/Sample, W validation and F; nullable fields preserved.|
|§3 pass/run/type, pressure, sack, disruption, turnover, explosive, yards/outcome, penalty and nullification|PASS|P independent flags; explosive derived from yards, never inferred from descriptions; F denominator and missing-label cases.|
|§3 formation/personnel, defensive alignment, injury/substitution, quality, unknowns and no tactical inference|PASS|Nullable fields and packet metadata; actual personnel coverage unavailable.|
|§3 individual round trips for every optional personnel, clock and injury field|NOT TESTED|Contract exists; T does not establish exhaustive field-by-field verification.|
|§3 distinguish direct facts, reported classifications, normalization, measurements and interpretation|PASS|I normalized contract, P counters and W synthetic scope, R renders separately labeled research.|
|§4 defensive generated pressure/sacks, eligible rushes and rates; offense allowed pressure/sacks, blocks and situations|PASS|P unit-specific flags and context groups; F separates eligibility, missing outcomes and raw rates.|
|§4 explosive production/concessions, opponent exposure|PASS|P known-yard scrimmage plays, 20+ convention; F opposite offensive direction.|
|§4 turnover events/rate, disruption opportunities, situational variation|PASS|Known-turnover scrimmage plays, separate disruption on eligible passes, P contexts and F. No possession or forced-turnover claim.|
|§4 justified exclusions with reasons|PASS|I/P/F: penalty, nullification, clock plays, special teams, absent flags and non-opportunities; first applicable reason per metric.|
|§5 raw counts, opportunities, rates, sample sufficiency, missing and contextual exposure, comparison limits|PASS|F checks two sacks on 10 vs 50, missing denominators, mixed directions; P explicitly leaves sufficiency unestablished.|
|§5 no arbitrary minimum; version and test any minimum if needed|PASS|No threshold adopted. Zero exposure is undefined, not a statistical minimum.|
|Mission: directional counterexamples, explanations, reproducibility, SICM linkage and private rendering|PASS|F, R and T; descriptive geometry, no CI substitution.|
|Mission: research SIM/PREDICT references and no activation|PASS|W links IDs only. No scenario or model invocation demonstrated by WP013.|
|Executed scenario comparison or predictive consumption in WP013|NOT TESTED|T has no execution evidence; a stronger obligation cannot be inferred from the mission.|
|Any continuation of §5, later sections or final acceptance list|NOT ASSESSED|Absent from original stored message. No inferred pass or invented criteria.|

## WP014A implementation

`services/sports-data/nfl-matched.ts` consumes the verified WP013 sides without changing the old report or digest. For each pressure, sack, disruption, explosive and turnover comparison, order is home defense, away offense, away defense, home offense. Use WP013 eligible counts and events separately by unit. Pressure family requires confirmed opportunity flags on pass plays (rush versus block); explosive requires known scrimmage yards, turnover a known scrimmage flag. No extra contexts.

`nfl-common-support-v1`: within each exact down, yards to go and pre-snap offensive lead/tie/trail label, weight is the smallest of four eligible counts. Zero-weight cells stay visible and contribute nothing. Each matched rate is sum(weight × cell rate) / sum(weight). This is standardization, not selection of individual matched plays. Unknown eligible context, inherited suppression, incomplete labels or no common weight withhold the matched finding. Raw rates remain inspectable. A zero exposure is not a measured zero event rate.

Require both independent directional differences to agree (absolute differences below 1e-12 treated as rounding noise). Higher explosive rates favor offense; other overlaps favor defense. A retained direction is WEAKER only if both gaps shrink beyond tolerance; otherwise REMAINS. Losing alignment, changing direction and newly aligned results are separate. Findings apply only within support. No minimum sample, significance, causal inference or winner. See Track A test evidence and gap register.

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
