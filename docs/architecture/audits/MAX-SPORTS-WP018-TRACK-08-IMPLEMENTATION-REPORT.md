<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 08 IMPLEMENTATION REPORT

## LIVE / VISION / REPLAY · TESTED_SYNTHETIC

sports-twin-local.ts ingest → studio/operations.ts reconstruct → model.ts (short module paths under services/sports-data/twins or the Pages sports directory).

Persist tick union with packet revisions. Reconcile event sequence, scores and observation times. Keep later ticks pending at gaps, expose last observation and index reviewed frame seconds; unreviewed references remain null. Replay is cutoff-bound and offline.

Acceptance boundary: Frame metadata only. No pixels analyzed, licensed feed, push synchronization, live freshness SLA or real tracking. Next verify clock offsets, late corrections and supervised media rights.