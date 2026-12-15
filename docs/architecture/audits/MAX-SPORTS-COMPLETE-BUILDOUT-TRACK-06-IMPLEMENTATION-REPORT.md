<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS · Track 06 Implementation Report

**MAX-ACCURACY · WP021A/B** | Owner: track 06. Source: `services/sports-accuracy/holdout.ts`.

**IMPLEMENTED → TESTED_SYNTHETIC** for the bounded contract only.

Trial[] + split and reporting end → binary-holdout-v1 hashed ledger. Require training end strictly before split, input as-of no later than issuance, split ≤ issuance < start < settlement ≤ end. One version per sport/game/model, unique forecast ID and identical outcome revision across models. Binary ties and null predictions are excluded. For eligible trials report mean squared probability error, negative natural log of realized likelihood (zero likelihood is infinite), ten fixed-width reliability bins with n, mean input and event frequency. Group by league and model. Never use a future result to generate model inputs.

Fixture archive runs the existing neutral simulator on league ID alone at 10,000 trials for seeds 42 and 73 on the same three synthetic finals per league. These are retrospective synthetic timestamps and sensitivity variants, not independently captured forecasts or separate trained models. The current target abstention is outside the archive. Existing correction history remains authoritative for persisted grades.

Integration boundary: fixture-only, non-operational. Invalid identity, timing or contract errors stop reconstruction; absent support is explicitly unavailable or abstained. See DEPENDENCY-GRAPH for cross-track ownership.

Next: Predefine chronological folds, independent archival receipt verification, model comparisons with paired intervals, market grading with push rules, reliability and drift thresholds. Keep abstention coverage separate.

Synthetic offline scope only. WP013 missing continuation: NOT ASSESSED. Live forecasting and production release: NO-GO pending separate authorization and validation.
