<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 10 VIDEO DELIVERY CONTRACT

Local GET /api/sports/digital-twins/{id}/monitor?seed=42 mirrors the existing sports namespace. Supported fixture seeds 42 and 73. Response portal-monitor-v1: owner, identity, issued/expires (epoch ms), health, clock, cutoff, provenance, digest, playback and relative url. Follow only the exact same-session /api/sports/digital-twins/{id}/view?seed=…&grant=… reference, no redirects. Response is spatial-v1 JSON. Render locally; deterministic seeking and a small frozen series need neither transcoding nor WebRTC.

No-store; 400 unsupported seed, 401 missing/expired session, 403 scope/origin/entitlement/ICV/grant, 404 unknown twin or endpoint, 409 changed digest, 410 expired reference, 429 quota, 503 unavailable sequence. Generic unexpected harness failure 500. Renew metadata on expiry, verify inputs again on conflict. This is local test infrastructure only. Production would require the existing sports.ts dispatcher, matching OpenAPI, staff controls and approved deployment.