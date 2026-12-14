<!-- coderabbit-ai-generated:v1 -->

# WP020 · PLUS TRACK 06 IMPLEMENTATION REPORT

**Accuracy · PARTIAL PASS** — local synthetic scope only.

Change: `benchmark · qualification/brief.ts`.

Lock the local cohort using the existing fixture benchmark neutral-baseline-v1 / 42, minimum 4 eligible games and maximum Brier 0.25. Expose per-model remaining eligible sample and archive ID alongside the candidate abstention. Use existing walk-forward, scoring, calibration and market checks.

Both leagues were one eligible game short per model and the target remained ABSTAIN. Inserting the target into the benchmark failed. Duplicate, overlap and revision regressions reran.