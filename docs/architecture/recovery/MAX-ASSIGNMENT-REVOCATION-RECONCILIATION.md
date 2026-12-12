<!-- coderabbit-ai-generated:v1 -->

# MAX-002B · Research assignment revocation reconciliation

**Governor decision: APPROVED, 12 December 2026.** @jurreaumax1354, MAX-002B-IMPLEMENTATION, task `fb3c7295-1e29-49f9-8dbb-16b4528791d4`. Authority covers local implementation, migration authoring, deterministic verification and PR submission only. WP003 `fa8467cb72bb0d66a6105710d968776df3bbf081` is an ancestor of base `fc96fb4815403830d1c3d804171fa57a50a384b2` through PR #18. The existing sequence ended at 0051.

## Decision and consumers

0032 releases a lease for retry by returning `running → assigned`. WP003 later detects lost authority and fails the execution. 0026 fails the workflow but only fails a **running** assignment. The old guard rejects `assigned → failed`; the assigned row retains its slot even though recovery only considers running executions.

0052 permits `assigned → failed` only for the evidence below. `failed` matches the workflow and execution and keeps the five states in 0024. `assigned → accepted → running`, `running → completed/failed` and conditional `running → assigned` retain their readiness rules. Completed rows remain immutable. Ordinary `failed → assigned` still requires an active ICV. A proven revoked failure, including an in-flight failure, cannot reopen. Fresh authority for new work is a separate decision. No new actor or automatic retry is selected.

The research routes, `runtime_assignments` and Mission Control Research Runtime panel read the existing status, failure reason and times. The panel drops failed rows from active work. Startup checks workflow and assignment readiness; the failed workflow cannot start a new assignment. 0031 already closes orchestration jobs. Project orchestration, its ICV gateway and 0034 use the same assignment table but ordinary project failures lack the matching research execution and grant. WP003 checks for live session, current owner, expiry and running status still fence claims, renewals and result writes. Recovery remains due-time driven; revocation itself does not run a sweep.

## Evidence and atomicity

- `research_revoked_executions` joins the unique failed research execution to its assignment, workflow ID, original `execution_authorized` event keyed by execution ID, matching actor and Governor session. WP003's `AUTH_004` code and reason alone cannot qualify. Session creation must precede or equal grant time; the first revocation must fall between grant and failure, inclusive, in milliseconds.
- 0028 must corroborate the session timestamp and reason with the same user's targeted or all-session `staff_revocations` action, or an account-wide `staff_refresh_replays` event. Expiry, lost configuration, another user's session and later revocation are insufficient.
- `research_revoked_retries` also requires a failed research workflow, matching correlation, no result, all lease fields cleared, no pending retry, and both `retry_scheduled` and `assignment_requeued` for the same positive attempt, actor and assignment between start and revocation. Missing or conflicting evidence leaves the discrepancy for Governor review. Do not resubmit it.
- 0026 inserts `execution_failed` after updating the workflow. 0052 consumes that insert inside the same SQL statement, independent of sibling trigger order. The migration backfills already assigned rows with the same eligibility view. Only status and `completed_at` (execution finish) change. Existing 0026 releases the capacity slot; the grant, execution, workflow history, immutable identity, request fields and revocation evidence remain intact.
- Conditional updates serialize concurrent deliveries. Only the new edge writes `assignment_reconciled` with the original correlation and actor, execution ID, attempt, cause, revocation time and actual reconciliation time. Its stable primary key prevents duplicates even across downgrade/reapplication. Count this informational event separately from execution failure. An audit error aborts the statement, including the slot release; the local D1 migration batch also rolls back schema changes on failure.

## Rollback and operational limits

Apply the matching `0052_research_assignment_revocation_reconciliation.down.sql` as a single local D1 batch before downgrading its dependencies. It drops the new triggers and views, restores the 0032 guard and removes only the migration ledger entry. It keeps reconciled rows, released slots, audit events and revoked sessions as they are. **This is a schema rollback, not operational recovery.** It restores both the discrepancy risk and the old reopening rule. Keep recovery paused, retain WP003 and review discrepancies before any separately approved operational change. No hosted or production verification, deployment, alarm or schedule activation is authorized.

## Local verification

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4a8f3372fb0c2b02fa34620dacffedbef8b55db981e770d5f14f2efadab91b47 -->

Ubuntu 26.04, Node 24.21.0, Vitest 5.0.5, local Workers/Miniflare D1 with synthetic fixtures. The 16-file run passed 198 tests (0 failed, 0 skipped), including the three WP003 suites, ICV lifecycle, project recovery, ownership, security, RBAC and migration tests. `research-runtime.spec.ts` exercises actual up/down/up, interrupted live and migration writes, negative evidence cases, duplicate and racing recovery, one slot deletion, stale renew/claim/commit, preserved records and ordinary retry. Synthetic scheduled-handler calls do not activate a schedule. Factory alarm tests are outside this authorization.

Wrangler 4.152.0 applied the chain through 0052 to a fresh local database, executed all seven down statements, then reapplied only 0052 (eight statements). The workspace typecheck excludes integration specs. The additional strict check found seven existing test calls passing non-UUID idempotency keys. Explicitly typing the helper key as a string fixed these; the focused typecheck and all 45 runtime tests passed on rerun.

```sh
npx --no-install wrangler d1 migrations apply DB --local --persist-to /tmp/max002b-local-d1
npx --no-install wrangler d1 execute DB --local --persist-to /tmp/max002b-local-d1 --file apps/worker/d1/rollbacks/0052_research_assignment_revocation_reconciliation.down.sql
npx --no-install wrangler d1 migrations apply DB --local --persist-to /tmp/max002b-local-d1
npx --no-install tsc --noEmit --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2022 --types @cloudflare/workers-types,@cloudflare/vitest-plugin/types --strict --skipLibCheck tests/integration/research-runtime.spec.ts tests/migrations/rollback.spec.ts
npx --no-install vitest run tests/integration/research-runtime.spec.ts tests/migrations/rollback.spec.ts --maxWorkers=2
npx --no-install vitest run tests/integration/research-runtime.spec.ts --maxWorkers=1
```


<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8992fbec2e2ab7c21c0ce0e966901607484c998fe9bb3facde38aca358db3a3d -->

```sh
npx --no-install vitest run tests/integration/research-runtime.spec.ts tests/integration/research-startup.spec.ts tests/integration/staff-auth.spec.ts tests/integration/project-orchestration.spec.ts tests/integration/project-icv-gateway.spec.ts tests/integration/workflow-api.spec.ts tests/icv tests/unit/capability-resolver.spec.ts tests/migrations tests/rbac tests/security-escalation.spec.ts tests/workflow-history.spec.ts tests/workflow-engine.spec.ts tests/e2e/pagination.spec.ts --maxWorkers=3
npm run typecheck
npm run openapi:lint
npm run openapi:test-rules
npm run openapi:runtime
npm run build -w @portal/pages
npx --no-install wrangler deploy --dry-run
```

All listed commands passed. Spectral reported 15 warnings and zero errors (91 operations validated). Pages reported large chunks. The first dry run needed the Pages build. The first rollback run rejected a comment-only D1 exec line; removing it allowed all 38 focused tests to pass. The initial expanded fixtures shared D1 state; resetting the synthetic database per case fixed the collisions. Counts from focused reruns overlap the final suite.


<!-- /coderabbit-ai-generated:v1 -->
