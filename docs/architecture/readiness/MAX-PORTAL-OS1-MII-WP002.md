<!-- coderabbit-ai-generated:v1 -->

# MAX-PORTAL-OS1-MII-WP002 — lifecycle contracts and implementation readiness

**Decision: continue local WP001 on the existing command branch. Hosted execution and general cross-space authority remain blocked.** No independently signed Founder approval for a general lifecycle protocol was identified. Existing interfaces below describe executable repository behaviour and ownership responsibilities; they do not establish human appointment or approval.

## Branch selection — MAX-PORTAL-OS1-MII-WP001

Selected existing local branch **coderabbit/portal-os1-command-infrastructure/0f25a75d**, starting HEAD **f6f35fa7d9c45db8360eb2ea79b12f193bcc6705**, equal to the observed origin/main. This branch is assigned to the current task and has no published ref. The implementation is in its uncommitted working tree; checking out the SHA alone will not recover the edits.

| Existing GitHub branch | Observed HEAD | Comparison |
|---|---|---|
| coderabbit/portal-os1-bemax-design-consolidation/f7f82021 | 9632f8cb9336351d064d2d5d861e3d60321757a4 | Navigation and BE-MAX consolidation; 160 commits behind selected HEAD |
| coderabbit/portal-os1-integrated-shell/46234f31 | 2120ff916b427e184c26d5a372ba383069e24993 | 24 commits beyond consolidation; project context, step evidence and orchestration/tracker tests. 136 commits behind selected HEAD |

Evidence: git ls-remote --heads origin, git worktree list, git rev-list --left-right --count for each pair (zero commits unique to the older tip), and scoped diffs of ProjectPanel.tsx, icvs/project-plan.ts and project tests. The published branches are historical ancestors, not independent copies of the current MII patch. Neither contains unique commits to integrate. Retain both intact for reference. The selected checkout adds later bounded investigations and authority checks plus the local MII preview, four assignments, review gates and related acceptance and integration tests. No additional WP001 duplicate or max-mii-wp002-ecosystem-instantiation was visible among advertised heads. The latter is independent; no claim about its execution state.

## Control and evidence path

- apps/pages/src/pages/mission-control/components/ProjectPanel.tsx → apps/pages/src/api/projects.ts → apps/worker/src/routes/api.ts → apps/worker/src/routes/projects.ts. The BEEMAX tracker uses the same client. The separate routes/bemax-commands.ts proposal path rechecks confirmation, snapshot, expiry and input integrity before claiming a pending proposal, invoking the Worker and recording outcome. A proposal is not execution authority.
- openapi/paths/projects.yaml and openapi/schemas/projects.yaml define the project surface. access.ts and staff-jwt.ts resolve the principal. Governor is required even for project reads; customer, Operator and automation identities are not substitutes. Owner checks are separate. JWT writes recheck the live session in persistence. Existing opaque staff credential support is not a transferable grant. Production start/resume/review/retry require session plus PROJECT_ORCHESTRATION_ENABLED; production cancellation and handoff require a session. Queue uses current staff policy. Idempotent replay reads a receipt; it grants no new execution.
- icvs/project-plan.ts validates the bounded graph. apps/worker/d1/migrations/0034_project_orchestration.sql controls persisted transitions. project-orchestration.ts binds inputs before dispatch; project-evidence.ts reconciles identity, correlation, result, assignment, workflow and review. Migration 0035 preserves operation receipts. Project detail reports events, dependencies, step results and optional factory link. BEEMAX evidence reads are owner scoped. The Factory owns destination state through factory.ts and factory-authority.ts with D1 projections; migration 0040 governs intake.
- docs/PORTAL_OS1_ARCHITECTURE_AUTHORITY.md is a target. ICVS coordinates policy; MAX-CORE supplies shared foundations. portal-os/universe.ts is read-only intelligence. contracts/workflows.api.json and runtime/workflow-engine describe adjacent workflows, not new project permissions. contracts/ecosystem/v1/README.md explicitly describes a D02 metadata-only candidate. No assumed global registry.

## Contract matrix

P = Portal Worker (enforcement, transactions and reporting); I = ICVS (plan and policy); F = Product Factory (destination journal). G = initiating Governor, O = owning Governor. Relative paths under /api/projects. All POSTs require Idempotency-Key (8–255 visible characters); owner and operation scoped, shared key space for step and final reviews. Identical key and input returns 200 replay and current detail or same intake IDs. Changed input conflicts; never use a fresh key to resolve an uncertain outcome. Reject invalid input, missing authentication, wrong role or lost eligibility; check authoritative journal before retry. All grants remain project-specific. Cancellation fences future results but cannot recall external calls.

| Operation · technical owner / principal | Request → response and preconditions | State, concurrency, evidence, failure and recovery |
|---|---|---|
| List / detail · P / G | GET list with limit 1–100, cursor, optional owned conversationId and excludeCancelled → page. GET /:id → owned Project. | Read-only; cancelled excluded before pagination when requested. Unknown/inaccessible detail returns 404. Refresh on ambiguity; events and correlation are evidence, not grants. |
| Create · P+I / G | POST explicit name, module, 1–8 acyclic steps or MAX-LAYER template plus optional owned conversation. Registered capability mappings. 201 Project. | Atomic queued project, child workflows, reserved IDs, dependencies, project_created. Actor/key and plan hash deduplicate concurrent requests. Missing registration 409. No automatic start. |
| Rework · P / O | Runtime creation variant reworkOf referencing an owned rejected step result, with a new validated plan. 201 new Project. | Original result retained. New authority and correlation; rework_requested links source IDs. Missing source 404. Same queue replay rule. OpenAPI gap below. |
| Start/resume · P / O | POST /:id/start with {}. Queued or paused, active role mappings and required adapters. 202 Project. | Guarded start row binds session and sets running. Missing service 503 or changed state 409. Re-read on unknown outcome; fresh owner session and new command for legitimate resume. |
| Claim, dispatch, record · P+I / internal runner under owner grant | Pending due or expired running step, approved ancestor closure, active ICV, matching assignment/workflow. Research adapter or ICV gateway → bounded stored draft. | Two-minute lease, unique claim, step_started/reclaimed, inputs_bound and immutable result_stored → review. Stale claims cannot commit. Up to three automatic attempts with backoff. Non-research interrupted dispatch needs matching completed receipt; otherwise reconcile, never blindly redispatch. |
| Step review · P+I / O | POST /:id/steps/:step/review; reason 1–500 trimmed, decision approved (default) or rejected. Running parent, review step and stored evidence. Approval checks mappings and ancestors. 200 Project. | One decision and review_recorded with reason. Approval completes step and releases children. MAX-LAYER creates next step atomically; discovery approval requires research binding. Rejection fails project and preserves result. Stale authority/evidence blocks decision. |
| Final review · P / O | POST /:id/review; same reason and decision, project review state and all step approvals intact. 200 Project. | Final approval completes, rejection fails. Immutable decision; no build/publication. Dispute requires separate authorised reconciliation. |
| Retry · P+I / O | POST /:id/steps/:step/retry, reason 1–500. Failed project and failed resultless step, active mapped ICV; research, completed receipt or never claimed operation. 202 Project. | Retry receipt and session, pending step, project running, existing IDs. Uncertain operation 409; hash and identity still checked on recovery. Rejected result cannot be overwritten. |
| Cancel · P / O | POST /:id/cancel with reason 1–500. Queued, running, paused or review. 200 Project. | Unique cancellation record and event, project cancelled; open steps fail, workflows stop and leases clear. Terminal conflict 409. Preserve results and reconcile in-flight consequences. |
| Factory handoff · P→F / O | POST /:id/factory-handoff; name 2–120, brief 20–4000. Completed owned max-games, valid step/final evidence, actor available. 201 {projectId,productId,replayed:false}. | Single atomic Idea, grant when session bound, activity, link and event. Conflicts roll back. Non-2xx activation or lost response preserves receipt; inspect logs, link and actor journal. Identical replay never activates again. No source cancellation or publication implied. |
| Pause/reclaim · P / runner | Existing authority lost during processing, or due work selected by scheduled scan (up to 20). | Pause returns running steps to pending and clears leases. Project errors logged independently. No general pause endpoint. Restore owner authority and reconcile receipts before resume. |
| Factory recovery/decision · F / original grant and distinct authorised Governor decision | Actor /run or alarms; scheduler considers up to 50 eligible intake records without events. /decision checks pending approval identity, allowed status and applicable package evidence. | Actor serialises journal, replays pending D1 projection, stops on lost grant or exhausted recovery. Decision goes to Ready or Archived; further release requires its own evidence. No automatic reassignment of revoked authority. |

## Transition and dependency map

- Project: queued → running ↔ paused; running → review → completed or failed; execution or step rejection → failed. Eligible explicit retry → running. Cancel only from queued/running/paused/review.
- Step: pending → running → review → completed; transient backoff or pause → pending; failure/rejection → failed. Results and decisions remain distinct.
- MII: research approval → independent dependency analysis and continuity writing → readiness review consuming all three approved inputs → separate final decision. This is a preset within one project. Only eligible MAX-GAMES projects have factory intake. Project remains completed after handoff.
- Registry and dependency evidence: registries/modules/index.json and registries/topology/topology.json (WP001), registries/topology/lifecycle-dependencies.md (WP002). Registry labels provide no membership or delegation. No external registry publication.

## Approval register

All new decisions below are outstanding. The roles identify who must decide, not named or inferred appointees. Require a scoped, dated decision with owner, version, expiry and evidence reference.

| Decision | Required authority | Evidence to close |
|---|---|---|
| Define space ownership, registration, delegation, suspension, retirement and stable IDs | Founder appoints registry steward and participating space owners | Signed lifecycle and actor/operation matrix distinguishing deployment, account, space, module and project |
| Publish registry and adopt portable metadata | Founder and registry steward | Confirm destination, publisher, version, audience, retention, compatibility and rollback; D02 metadata alone cannot grant rights |
| Cross-space execution and evidence transfer | Origin and destination owners plus designated security and data owners | Exact grants, identity mapping, recipient/purpose, expiry, revocation, deduplication, conflict and refusal policy |
| Rework request mismatch | Portal API owner plus governance/data owner | Runtime accepts reworkOf; closed explicit and MAX-LAYER OpenAPI requests omit it. Decide supported consumers and versioning or deprecation. No schema edit or new client use pending approval |
| Recovery beyond current grant or prior side effects | Factory and source/destination owners | Authorise compensation, issuer renewal, reconciliation and escalation; never rewrite historical decisions |
| New APIs, migrations or permission changes | Founder or designated API, database and security owners | Review exact diff, compatibility, restoration plan and regression evidence first |
| Hosted test and provider use | Governor/change owner, infrastructure, DBA, security witness, legal/privacy, provider and budget owners | Isolated target, test identities and source rights, spend ceiling, redacted receipts, stop criteria and witnessed restore. Separate release authority required for production |

## Staging verification checklist — pending approval

- [ ] Bind approval to exact revision and build hashes, named release, incident, database and rollback owners, scope, expiry and stop conditions. Preserve prior Worker, UI, route and configuration versions.
- [ ] Inspect staging Worker, hostname, origin allowlist, auth configuration, isolated D1 identifier, trigger/index/migration inventory and restore point. Separate Durable Objects, storage, service bindings, callbacks, queues and alarms. Reject any production or customer commerce target.
- [ ] Prepare approved synthetic owner and second Governor, Operator, anonymous and customer cases. Verify expiry, refresh, logout, revocation, role loss and cross-owner denial. No development bypass on staging.
- [ ] Verify four active capability mappings, research catalogue and source rights, domain restrictions, reader quotas, provider identity and budget, model and factory bindings, receipts and redaction. Keep real traffic disabled pending permissions. Source configuration disables embedded research, sets reader quota zero and has no active cron. Verify hosted settings independently. A shared tick requires review of every scheduled job.
- [ ] Seed synthetic queued, paused, failed, rejected, approved and ambiguous operations plus unrelated spaces. Agree retention and cleanup before writes. Preserve audit history; remove disposable data only through approved procedures.
- [ ] Rehearse status reads, decisions, cancellations, concurrency and replay, revoked session during writes, lease loss, stale results, owner isolation, denied cross-module intake, disputed lineage and actor refusal/lost response. Confirm a single receipt and no duplicate activation. Trace both source and destination.
- [ ] Retain redacted expected and observed statuses, event sequence, time, principal, build, environment, correlation, workflow, assignment, result, decision and product references. Distinguish persisted evidence, operational logging and incident delivery. Verify alert routing independently.
- [ ] On any unexpected write, authority loss, billing, routing drift or missing evidence, stop new execution. Account for outstanding calls and alarms; preserve journal and grants. Restore prior matched assets and Worker and test D1 recovery in isolation. Compare receipts, repeat denial checks, witness recovery time and data loss objectives before reopening.
- [ ] Reconcile against docs/architecture/readiness/MAX-OPERATIONAL-ROLLBACK-PLAN.md, MAX-SCHEDULE-AND-RECOVERY-MATRIX.md and docs/architecture/recovery/MAX-EXECUTION-RECOVERY-MODEL.md. Obtain independent sign-off; local results alone cannot release the service.

## Implementation evidence

- apps/worker/src/routes/projects.ts reports non-successful activation with project/product IDs and HTTP status, or unknown transport outcome with IDs only. No raw response, exception or brief. An intake receipt remains valid. tests/integration/project-factory-handoff.spec.ts verifies one actor call, unchanged source completion, Idea stage, a single handoff event and consistent replay for both failure cases.
- apps/pages/src/pages/mission-control/components/ProjectPanel.tsx now shows step decision controls and Discovery review state only for a running parent, matching migration 0034 and BemaxProjectTracker.tsx. No Worker permission change. Cloud Chromium on local Vite 8.3.5: synthetic project detail with a review step showed both controls for running and neither for paused or failed. Other API calls initially encountered an offline Worker; after restarting local Wrangler the normal project list returned 200 and loaded. No live calls were used for this verification.
- tests/acceptance/embedded-project-services.spec.ts verifies that even after full approval neither a Portal MII assessment nor a Sports project can create a Games handoff (409, no link, module and completed status retained). Synthetic research and model responses only.

### Reproduction and results

From the repository root, Node 24.21.0, npm 11.19.0, locked dependencies, synthetic local Cloudflare fixtures:

| Command | Outcome |
|---|---|
| npx vitest run --maxWorkers=2 | 1,071 passed in 141 files. Run started before the final UI and acceptance edits. |
| npx vitest run --maxWorkers=2 tests/acceptance/embedded-project-services.spec.ts | Final two cases passed separately; do not add to broad count. |
| npm run typecheck | All workspaces passed after edits. |
| NODE_ENV=production npm run build -w @portal/pages | Passed after edits. |
| git diff --check | Clean tracked patch. |
| npm run openapi:lint, npm run openapi:test-rules, npm run openapi:runtime | Earlier WP002 results reused: passed; bundled lint 15 warnings and runtime lint 13 warnings. |
| npm run test -w max-core | WP001 result reused, unchanged inputs: 101 passed. |

Full Playwright, live providers, hosted staging, disaster recovery and production release are outside these results. No commit, push, merge, hosted activation or deployment. No new contract, permission or schema.
