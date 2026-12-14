<!-- coderabbit-ai-generated:v1 -->

# WP021 · Track 08 Implementation Report

**Replay · PASS** · local synthetic scope only.

sports-room-local.ts verifies separate SHA-256 allowlists for the simulation and film versions at process startup. Film playback checks the current snapshot, edition and game cut before range delivery. No fallback from an unrecognized edition.

Both approved films returned 88 bytes for bytes=12-99. Stale snapshot 409; invalid edition 404; expired session 401. Inherited rights, clocks, normalization and replay checks rerun.

Local fixture clips only. The film clock is an independent synthetic illustration, never aligned to actual events. A new encode needs review and a new digest. Require rights, clock anchors, tracking quality and recovery evidence for external recordings.
