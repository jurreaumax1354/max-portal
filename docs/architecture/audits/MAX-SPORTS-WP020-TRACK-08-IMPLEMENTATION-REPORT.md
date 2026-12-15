<!-- coderabbit-ai-generated:v1 -->

# WP020 · TRACK 08 IMPLEMENTATION REPORT

**Replay and media · PASS** — bounded local synthetic scope.

Implementation: `apps/worker/src/sports-index-local.ts · frameStore`.

Index normalized reviewed synthetic frame sets by game, source and revision in isolated D1 timeline20. Later revisions require the preceding digest. Recover by rechecking rights, alignment and both stored and recomputed fingerprints. Preserve gaps and missing coordinates instead of inserting interpolated evidence.

Acceptance evidence: Both sports exercise D1 reconstruction with a 35 ms mapping, confidence and expired-rights rejection. Inherited checks cover review, revision and source clocks. The investigation restart is separate from these frame-store tests.