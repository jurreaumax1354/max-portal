<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS · Track 04 Implementation Report

**MAX-SIM · WP020A** | Owner: track 04. Source: `services/sports-data/studio/scenarios.ts · experiment / verify`.

**IMPLEMENTED → TESTED_SYNTHETIC** for the bounded contract only.

Frozen cut → recomputed geometry and panels → sport-labelled period-bootstrap-v1. Both leagues share a sampler, with distinct empirical period pools and sport-specific eligibility. Four independent draws with replacement per side per trial. Compare all periods with the behind or level subset at the same seed. No extra home, injury or player effects. UInt32 LCG, 1–10,000 trials; UI uses 500. Missing CI, matched evidence or either pool suppresses the branch. Return score histogram, ahead/behind/tie counts, means, original neutral benchmark, configuration, hashes and assumed sampling rule. Verify recomputes the full run. This is a sensitivity experiment, not a forecast distribution.

Integration boundary: fixture-only, non-operational. Invalid identity, timing or contract errors stop reconstruction; absent support is explicitly unavailable or abstained. See DEPENDENCY-GRAPH for cross-track ownership.

Next: Implement paired game-block resampling and possession/drive transition branches with held-out score-distribution checks against neutral and simple historical benchmarks.

Synthetic offline scope only. WP013 missing continuation: NOT ASSESSED. Live forecasting and production release: NO-GO pending separate authorization and validation.
