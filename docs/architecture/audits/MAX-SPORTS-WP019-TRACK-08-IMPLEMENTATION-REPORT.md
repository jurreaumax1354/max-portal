<!-- coderabbit-ai-generated:v1 -->

# WP019 · TRACK 08 IMPLEMENTATION REPORT

## Replay · PARTIAL PASS

Local synthetic implementation only. No real-data or operational acceptance.

Code: `qualification/tracking.ts → align`. Local services are in apps/worker/src, research modules in services/sports-data, and Broadcast in apps/pages/src/pages/sports.

Gate fixture frames separately from coordinates. Join reviewed events to immutable source/game digests, check reviewer time and map sample index to relative media milliseconds. Missing samples or review prevent continuous playback. Existing WP018 event journal remains the recovery source.

**Acceptance basis.** Checked a 25 ms offset, expired permissions, coordinates-only denial, stale review and missing initial sample in a linked revision. Mobile replay withheld unreviewed media.

**Limit.** No licensed video, live ingestion, drift estimation or real classification. Require sample-level review and rights revocation feed before accepting actual assets.