<!-- coderabbit-ai-generated:v1 -->

# MAX-PORTAL-OS1-MII-WP001 — command readiness

Local implementation on max-portal f6f35fa7d9c45db8360eb2ea79b12f193bcc6705 plus the uncommitted changes identified below. **Hosted decision: no-go.** “Verified” applies only to the named local behaviour. No deployment, provider trial, live authority or independent acceptance is implied.

## Command path

1. In Mission Control → Projects choose the owning domain, select MII readiness assessment and enter a public research objective (1–150 characters). Review the actual assignments and dependencies. Confirm to queue. Select the project by its own ID and verify the domain before starting.
2. Start separately as the requesting Governor. The Worker checks configured services, active capabilities and authority. Production execution requires an enabled project runtime and a session. A refusal is a stop signal, not an empty successful report.
3. Review the research result. Approve with a reason or reject. Once approved, dependency analysis and continuity writing can progress independently; the Worker can claim them sequentially. Neither may approve the other. Review both outputs. The review ICV consumes all three approved inputs; the Governor decides on the output and separately on project completion. No readiness decision publishes, deploys or activates a space.
4. Expand Project events → Trace to reconcile event, correlation, step and result references. Treat model output as a draft. BEEMAX project findings are scoped to approved evidence; approval alone does not validate external facts. Use the existing alert controls for acknowledgement, investigation, assignment and resolution. A recovery log alone does not create an alert.

## Contract and dependency map

No named MII protocol or independent shared MAX SPACE write target was found in the checkout. Here MII is a version of the existing explicit project plan, not a reserved capability or a new authority. The server validates a general graph; it does not attest that any arbitrary submitted graph followed this preset. Actor ownership and project ID constrain reads and decisions; a module label is not a tenant access grant. Separate space membership, provisioning and retirement require an authoritative lifecycle contract.

- icvs/project-plan.ts → apps/pages/src/api/projects.ts → existing POST /api/projects. The plan is stored with workflow, assignment and dependency identities. No new endpoint, migration, or stored status.
- apps/pages/src/components/InvestigationPreview.tsx and apps/pages/src/pages/mission-control/components/ProjectPanel.tsx expose preview, queue, start/resume, decisions, failure recovery, cancellation and event trace. Pages controls are advisory; apps/worker/src/routes/projects.ts checks authority at persistence. A failed session check during queue aborts the batch via the required actor constraint. Reconcile failures against the owner list and original request key.
- apps/worker/src/project-orchestration.ts → existing research adapter and project ICV gateway → D1 results, operation receipts and Governor decisions → apps/worker/src/bemax/evidence/project.ts. Each scheduled pass considers up to 20 due projects. A per-project error logs its ID and leaves subsequent projects eligible. This does not guarantee fairness across an indefinitely failing page.
- registries/modules/index.json and registries/topology/topology.json are the local shared declarations behind /api/registries. Original 15 entries and five nodes retained in order; portal-os1 and icvs appended. Portal governs ICVS; both depend on MAX-CORE; ICVS provides reviewed inputs for BEEMAX (existing bemax ID). Health remains unknown. Declarations do not register a running executor or modify the product catalogue. MAX-recovery-001/dependency-map.md records Git ancestry, not runtime dependencies.
- MAX-MII-WP002 and MAX-REVENUE-WP003 remain independent. No sibling work state or external registry publication attested. Handoff: consume the above declarations and local evidence under MAX-PORTAL-OS1-MII-WP001; do not infer commercial qualification, rights clearance or revenue readiness.

## Deployment and recovery specification

Follow docs/architecture/readiness/MAX-OPERATIONAL-ROLLBACK-PLAN.md, MAX-PROVIDER-BINDING-MATRIX.md and MAX-SCHEDULE-AND-RECOVERY-MATRIX.md in that directory. PORTAL-OS1-RR-004/PORTAL-OS1-RR-004-READINESS.md remains a separate no-go checkpoint.

1. Obtain Governor change approval, independent witness, named release/database/incident owners, isolated staging route and approved previous Worker and Pages versions. Record binding names and scopes, D1 backup/restore point, applied migration and trigger inventory, pending jobs, provider operation IDs, asset and bundle hashes. Reject mixed environments. Require a separate approval for any database change.
2. Use the locked dependencies and production Pages build, validate the Worker bundle with a dry run and compare staging settings against wrangler.toml. Require session signing and revocation storage, configured staff identities, isolated D1, four active capability mappings and matching workflow history. Check the project orchestration gate, research source binding or approved embedded catalogue, allowed domains, reader quota, browser and Durable Objects. Verify executor identity, model binding or scoped provider token, deduplication, zero-spend controls and logging. Require source licence, privacy, retention and provider processing approval before sending real data.
3. Hosted activation is blocked. The checked-in embedded research switch is false, reader daily limit zero and cron list empty. No evidence establishes live overrides. Require separate approval for a scheduler and every affected shared tick job. Never fire a shared tick as a probe. Rehearse anonymous, customer, Operator, second Governor, expired and revoked denial; run a synthetic accepted and rejected plan, inspect receipts and audit logs, and compare health and alert delivery before promotion.
4. On authority loss, unexplained results, repeated errors, unavailable telemetry or unexpected billing, stop new work. Preserve request keys, timestamps, event sequence and provider receipts privately. Revoke affected sessions through authorised controls, reconcile each assignment and check leases before resuming. A two-minute lease expiry is not proof a provider never ran. Automatic attempts are bounded at three; do not redispatch an uncertain operation. Resume paused work with a fresh owner session, retry only when the Worker can reconcile, or cancel with a reason. Retain rejected results; rework uses a separate project.
5. Under rollback approval restore the previous matched assets, Worker and configuration; reconcile outstanding operations and object alarms separately. Preserve D1 history, audit and idempotency records. Test restore in isolation, compare receipt counts, recheck denials and trace one synthetic workflow end to end before reopening. Recovery time and loss targets, on-call escalation and restore witness remain outstanding.

## Acceptance matrix

| Capability | Status | Acceptance evidence and limit |
|---|---|---|
| Command and Mission Control | Verified | Local project queue, start, decision, cancellation and receipt history; tests/integration/project-orchestration.spec.ts |
| Governor policy | Verified | Owner checks, restricted roles, capability withdrawal and session loss at queue/start/cancel; same suite |
| MAX SPACE registry and lifecycle | Partial | Local declarations plus project lifecycle; no autonomous provisioning, retirement or external sync |
| MII | Verified | tests/acceptance/embedded-project-services.spec.ts: both branches available, one approval insufficient, final decision separate, four results and three executor receipts. Local interpretation only |
| BEEMAX | Partial | Same test reads four owner findings and zero for a different Governor. apps/worker/test/bemax-evidence.test.ts covers scope. No live inference verification |
| ICV/ICVS | Verified | Registry, assignment, review, lease and suspension checks; tests/integration/registry-api.spec.ts and orchestration suite |
| MAX-CORE | Verified | Existing local D1 adapter, isolation and witnessed checkpoint; apps/worker/test/max-core-storage.test.ts. No separate hosted runtime claimed |
| Interoperability | Partial | apps/worker/test/ecosystem-routing.test.ts preserves existing topology IDs, validates references and permissions. Hosted peer connections untested |
| Observability and incidents | Partial | Event trace, recovery fault log, existing alert controls and tests/security-escalation.spec.ts. No on-call delivery witness |
| Evidence and provenance | Verified | Reviewed dependencies, matching receipts, immutable rejection, BEEMAX scope; synthetic sources only |
| Session and customer isolation | Verified | Local race and revocation cases plus apps/worker/test/api.test.ts customer denial. No production identity attestation |
| Recovery | Partial | Reclaim, stale lease, owner resumption and independent project progress tested; scheduled operation and disaster restore unverified |
| Staff workspace | Verified | Local Chromium plan preview, existing governed project controls, Pages compilation |
| Operational readiness | Blocked | Independent acceptance, hosted bindings, legal clearance, funding and release approvals outstanding |

## Local evidence

Node 24.21.0, npm 11.19.0, locked dependencies, Vitest 5.0.5, Wrangler 4.152.0. No live AI or research request. Reproduction from repo root:

| Command or exercise | Result |
|---|---|
| npm ci --include=dev --no-audit --no-fund | Installed; npm reported unapproved package scripts |
| npm run typecheck | All workspaces passed |
| npx vitest run --maxWorkers=2 | 1,066 passed in 141 files; local Cloudflare fixtures |
| npx vitest run --maxWorkers=2 tests/integration/project-orchestration.spec.ts | 36 passed on final suite including late revocation and recovery fault cases. Counts overlap the broad run |
| npm run test -w max-core | 101 passed in 15 files |
| NODE_ENV=production npm run build -w @portal/pages | Passed |
| npx --no-install wrangler deploy --dry-run | Worker and 16 local assets bundled; no deployment |
| git diff --check | Clean code diff |
| Local Chromium with Vite development mode and local Wrangler | Health 200; plan preview showed four assignments; creation 201; start 409 (inactive ICVs); cancelled with reason 200; removed from active list. Local project a63dceea-c587-493c-85c7-f129843df5d7 |

Browser fixture: fresh npm run db:migrate:local through migration 0057, then npx --no-install wrangler d1 execute DB --local --file apps/worker/d1/runtime-icv-seed.sql. Start npm run dev:worker -- --local --var ENV:development --var ENVIRONMENT:development and npm run dev:pages. Open http://localhost:5173/portal/mission-control#projects. Development identity is synthetic. Successful dispatch was exercised separately in the Worker acceptance test with synthetic reader and model responses. No full Playwright run, hosted restore, live incident delivery or release validation.
