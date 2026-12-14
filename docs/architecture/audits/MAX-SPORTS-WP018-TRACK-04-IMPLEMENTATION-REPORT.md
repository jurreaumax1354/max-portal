<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 04 IMPLEMENTATION REPORT

## MAX-SIM · TESTED_SYNTHETIC

blocks.ts blocks → model.ts twin (short module paths under services/sports-data/twins or the Pages sports directory).

paired-block-v1 uses a seeded LCG for 256 paired trials. Select one intact prior game per side independently with replacement. Keep period order, action, unit, points and cluster. Record full selection sequence hash, first path, mean and empirical extrema. Compare seeds or omit blocks containing a unit.

Acceptance boundary: Scores are block resamples. No calibrated uncertainty, drive transition probabilities, opponent coupling or replacement player effects. Validate on authorized full trajectories.