<!-- coderabbit-ai-generated:v1 -->

# Staging Readiness Report

WP002 · MAX-001 · source `6a7200c78187920e9ed74a0928be09f9b6ced10c`

## Governor decision

**Ready for public catalogue read checks only. Hold hosted execution, unattended scheduling and transactional acceptance.** The named staging storefront served HTML and all seven catalogue endpoints with valid response shapes. The products page returned zero items. No hosted identity, inference, checkout, research or delivery transaction was tested. The running revision could not be matched to the audited SHA.

|Environment|Evidence|Readiness decision|
|---|---|---|
|Local / CI synthetic|Migrated D1, mocked providers, approved test fixtures. 18 focused assertions/test cases passed in five files.|Usable for repeatable integration evidence; no production authority.|
|Marketplace named staging|wrangler.marketplace.toml defines storefront, staging D1 and SPORTS_API → max-portal. Public GET smoke passed. Six DO class exports preserve namespaces; they are not six callable bindings.|Public reads operational at observation. Sports target has the same name as default production Portal; treat as non-isolated pending deployed metadata. Do not send a staging service credential there.|
|Staff Portal staging|wrangler.toml has no env.staging. Default explicitly sets production. No separate staff staging binding/deployment verified.|Blocked for hosted staff, inference, ICV and research checks. Do not substitute default Portal.|
|Default production Portal and Marketplace|Both declare the same D1 database; separate apps/auth. Neither default cron list schedules a tick.|Source inventory only; deployed configuration, credentials and health unknown. No production probe.|
|Private adapter defaults|Model, Brave, Exa, research, project, OIDC and payment Workers have their own manifests; no named staging sections. Private entrypoints alone confer no upstream binding.|Do not assume locality. Standalone project executor points to a different production-named DB than Portal; payment DB has a placeholder ID; OIDC config has placeholders.|

## Database state and compatibility

|Target|Expected migration family|Actual evidence / compatibility|
|---|---|---|
|Local Portal / Marketplace|apps/worker/d1/migrations, 0001–0051|Read-only local d1_migrations name comparison: 51/51 sorted names match, no extras. This is ledger evidence, not a schema checksum. Do not migrate the same database concurrently.|
|Marketplace staging: portal--staging-db|Same 51 files; CI applies before deployment on main push.|Public list query succeeds. No authenticated ledger, migration checksums, last deployment or full schema diff. Other routes may need later migrations.|
|Production shared: portal-os1-production4-db|Same 51 files; staff and storefront consumers share change exposure.|Not inspected remotely. Do not apply migrations or infer parity from CI configuration.|
|Project executor default: portal-os1-production1-db|Same migrations directory, different database target.|Ledger unknown. Independently verify migration set, accounting tables and identity boundary before wiring.|
|Private payment test DB|apps/customer-payments/migrations/0001_checkout_sessions.sql; wrangler.customer-payments.toml uses placeholder ID.|Local payment schema covered by WP001 customer-payments tests. Hosted state unknown; do not point at Portal DB.|
|Workers without D1|Model/web/Exa/research/identity standalone manifests have no D1 target. Durable Object migration tags for reader/quota classes are a separate mechanism.|D1 not applicable; namespace version, storage continuity and deployed tags unknown.|

Wrangler reports no authenticated operator in this sandbox. To close the gap, request read-only deployed version/binding metadata and names-only secret metadata per Worker. Have the database owner compare applied migration names/order to the manifest and inspect affected table/index/trigger definitions read-only. Record target, version and UTC evidence; a name match alone cannot detect drift. Never copy tokens or secret values.

## Approval gates and resource envelope

For this package: no hosted model calls, embeddings, purchases, file grants, ICV jobs or cron invocations. Public verification used GET only, limit one for each catalogue, no authentication. Proposed first private staging rehearsal: one isolated synthetic identity, one explicitly approved case, concurrency one, no recurrence, no billable fallback and zero external spend; abort on any unknown binding, stale permission, unbounded retry, ambiguous receipt or cost. These are proposed limits, not observed cloud quotas.

Portal defaults specify Workers AI 9,000 neurons/day and zero billed USD; workers-ai-budget.ts uses a 1.15 reservation buffer. Reservations and a zero policy do not establish an account-wide billing cap: obtain Free-plan or account hard-limit evidence, actual remaining ledger and exact model before a call. Exa quota ceiling is 2,000/month; embedded research reader is zero/day by default; signed grants last 15 minutes; MAX_PROCESS_HEAP_BYTES is configured at 2 MiB, not an account-wide limit. No measured browser, storage or provider account budget. Keep live execution on hold.

Governor decisions: assign an isolated Portal staging target and database; identify credential and budget owners; approve any provider fixture, test-mode processor and separate delivery target; select jobs individually and nominate a recovery operator before scheduling. A push/merge to main can deploy staging and apply migrations; do not use it to test this report.

## Evidence set

[Binding and credential inventory](MAX-PROVIDER-BINDING-MATRIX.md) · [Schedule and recovery](MAX-SCHEDULE-AND-RECOVERY-MATRIX.md) · [Test evidence](MAX-STAGING-TEST-EVIDENCE.md) · [Rollback plan](MAX-OPERATIONAL-ROLLBACK-PLAN.md)
