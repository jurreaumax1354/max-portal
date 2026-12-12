<!-- coderabbit-ai-generated:v1 -->

# Schedule And Recovery Matrix

WP002 · MAX-001 · source `6a7200c78187920e9ed74a0928be09f9b6ced10c`

## Effective intervals

No active cron expressions in wrangler.toml or wrangler.marketplace.toml. The commented intended settings are every minute for Portal and every five minutes for Marketplace; comments do not schedule work. No separate named staging cron is declared. No time-based trigger found under .github/workflows/. Deployed cron and pending DO alarm metadata are unknown. Owners below are code owners by responsibility; named on-call operators have not been supplied.

|Job and owner|Invocation / gate|Recovery behavior and evidence to inspect|
|---|---|---|
|Staff cleanup · Portal auth|Each Portal tick|Delete login attempts older than 24h; clear expired rotation response data. Next tick re-evaluates. Failure logged; no evidence this ran in staging.|
|Research startup · research-startup.ts|Portal tick; production requires RESEARCH_RUNTIME_ENABLED|Fenced job lease and live session. Recovery scans pending/expired jobs; three attempts, backoff 5/15s. Disabled default; no promise of wall-clock retry while cron paused.|
|Research execution · research-execution.ts|Same gate|Five-minute lease with one-minute heartbeat; transient retry delays 5/15/30/60s, attempt limit five. Inspect execution ID, owner, expiry and result before any requeue. Demo result is not research.|
|Project DAG · project-orchestration.ts|Portal tick; production requires PROJECT_ORCHESTRATION_ENABLED|Two-minute step leases, three attempts, readiness/parent/session checks before commit. A flag without a healthy executor cannot complete a step.|
|Intelligence capture · universe-api.ts|Each Portal tick|Daily product and department snapshots, keyed by day. Check sample dates and telemetry freshness; a later invocation is not evidence missing historical days were restored.|
|Compensation · execution.ts|Each Portal tick|Claims up to 25 due jobs using leases, validates adapter receipt; blocked attempts rescheduled with exponential delay capped at 15 minutes. Reconcile remote effects before retry.|
|Security escalation · services/security|Portal tick when escalation policies exist|D1 escalation repository and cooldown policies; inspect errors, alert history and existing deliveries before replay. No independent security timer demonstrated.|
|Sports feeds and grading · scheduled.ts|Each Portal tick; skip leagues without feed URL|Four attempts max per configured feed, 8s/request; record league errors and continue. Final-score grading scans pending prediction versions even when feeds are absent. No explicit SQL LIMIT in pending settlement scan: measure backlog first.|
|Product factory discovery · index.ts / FACTORY_ACTOR|Portal tick if actor bound|Up to 50 qualifying products; dispatch by product identity. Check factory run and worker_operations receipts before retry. Enabling one Portal cron invokes this alongside the other jobs.|
|Product factory alarm · factory.ts|Per-object event-driven; independent of cron|setAlarm for immediate continuation (~1 ms) or retry (30s). Existing alarm can fire while cron is paused. Inspect stored run/lease/receipt; no remote alarm inspected or modified.|
|Payment reconciliation · marketplace-worker.ts / marketplace.ts|Marketplace tick; skip without PAYMENTS|Check up to 50 pending/paid provider-backed orders ordered by last check. Owner-scoped order reads can separately trigger settlement. No actual order was read to test this.|

**Permission boundary:** index.ts checks production flags differently from non-production for research/project recovery. Do not assume a staging mode variable alone is a deny switch. Keep triggers absent; validate explicit actor, provider and session gates in isolation.

**Release events are different from schedules:** .github/workflows/ci-marketplace.yml verifies PRs; push to main after verify can migrate staging and deploy it, then smoke the catalogue. Manual dispatch from main can target production and checks approved SHA. Never dispatch this workflow as a read-only readiness probe. No hosted CI receipt or deployment revision was obtained.
