<!-- coderabbit-ai-generated:v1 -->

# Operational Rollback Plan

WP002 · MAX-001 · source `6a7200c78187920e9ed74a0928be09f9b6ced10c`

## Current disposition

No cloud change was applied by WP002; there is nothing to roll back in an environment. This runbook is for a separately approved staging rehearsal. Governor authorises entry and recovery; nominate one release owner and one database owner before proceeding. No procedure below grants authority to change production.

|Risk / stop signal|Containment and recovery under change control|Exit evidence|
|---|---|---|
|Wrong environment, cross-environment SPORTS_API or project database|Stop before sending credentials. Identify the actual deployed target on both sides, previous Worker version, assets, route, environment and bindings. Restore the previously approved staging version/config if a change was made. Do not redirect staging to production.|Read-only version and binding comparison; public smoke passes and other environment remains untouched.|
|Unexpected migrations or missing triggers/indexes|Stop writes and deployment. Capture applied ledger, actual schema, recovery bookmark/backup and last compatible application version. Restore and rehearse on an isolated copy first. A Worker rollback does not undo D1 migrations; down SQL is partial and can destroy later writes. Do not apply a reverse script by filename alone.|Database owner validates row counts, referential integrity, ownership and event/receipt continuity; Governor signs off before any live data recovery.|
|Provider unavailable, unexpected billing or wrong model|Stop new requests, retain call accounting and reservations, compare operation IDs against provider evidence. No fallback to billable or unrelated provider. Restore previous approved staging binding/secret version via the credential owner without logging it.|Single approved fixture succeeds and missing-provider check fails closed. Billing ceiling and remaining allowance independently attested.|
|Research/project timeout, revoked session or duplicate result|Stop new assignments; preserve job IDs, session status, lease owner/expiry, attempt counters and results. Do not clear rows or bypass fencing. Wait for lease expiry, inspect for an existing receipt, then let an approved recovery invocation reclaim only eligible work.|One canonical result for operation, bounded attempts, audit events and reviewer identified; invalid session cannot commit.|
|Unexpected timer or factory side effect|Record deployed triggers and queued/running work. Restore previously approved trigger state; disabling a cron cannot cancel in-flight work or object alarms. Inspect per-product DO state and external receipts separately. Never manually fire the shared Portal tick as a diagnostic.|No new unexpected invocation, outstanding jobs accounted for and approved compensations traceable.|
|Order or grant discrepancy|Stop issuing new checkouts/grants in the test tenant. Preserve provider reference, order, customer, entitlement and grant expiry. Reconcile via trusted test provider only; never mark paid manually or refund a real transaction as a probe.|Test refund blocks access; other customer denied; expired/revoked grant cannot deliver.|
|Credential scope or disclosure concern|Halt rehearsal and notify designated credential owner through the approved incident process; rotate only with authorisation and validate binding names/scopes without reading values into the report.|Old credential rejected, new scoped fixture works, audit trail contains no secrets.|

**Recovery is complete only when** the owner records the environment and version restored, evidence of any remaining durable effects, bounded post-recovery checks, and the Governor’s disposition. Never restore a previous Worker over a schema it cannot read. Keep production promotion, migration reversal, secret rotation and scheduler activation separate decisions.
