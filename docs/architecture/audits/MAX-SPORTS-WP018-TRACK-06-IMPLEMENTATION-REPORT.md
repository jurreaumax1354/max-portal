<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 06 IMPLEMENTATION REPORT

## MAX-ACCURACY · TESTED_SYNTHETIC

validation.ts walk/gradeLine → sports-accuracy/holdout.ts (short module paths under services/sports-data/twins or the Pages sports directory).

Group evaluation forecasts by start; earlier games must be settled before earliest issue in each fold. Retain baseline Brier, log loss and reliability. Error = p minus outcome, drift = current Brier minus prior model average. Report leave-one-game range and bounded-loss interval clipped to [0,1], radius sqrt(log(40)/(2n)), conditional on independent games. Grade supplied synthetic spread and total picks with push and abstention handling.

Acceptance boundary: Audit of frozen forecasts, not retraining. Independence and sample adequacy unknown. Separate evaluation owner must lock benchmark, minimum sample and calibration/drift tolerances in advance and verify untouched outcomes.