<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 09 IMPLEMENTATION REPORT

## BEEMAX / ICV / GOVERNANCE · TESTED_SYNTHETIC

apps/worker/src/sports-twin-local.ts localApi → sports-orchestrator/research.ts (short module paths under services/sports-data/twins or the Pages sports directory).

Read-only POST /api/sports/research?game=… accepts text in an authenticated session. Server supplies role, customer, entitlement and hourly limit; verified REQUEST_ONLY ICV required. Atomic D1 receipt insertion meters permitted requests and monitor grants across sessions. Portal retains command authority. No marketplace dispatch.

Acceptance boundary: Single fixture principal and shared synthetic catalog. No production auth, customer data partitions, invoicing, denied-action ledger or signed cross-project trust. Next wire approved identity provider and independently test boundaries.