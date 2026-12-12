<!-- coderabbit-ai-generated:v1 -->

# MAX IMPLEMENTATION ROADMAP

**WP001 · baseline** `ec1a3eb082491ab10aa0e61cf006e029100747a0`

## Scope

Prioritised implementation backlog for Governor decision. All items PLANNED; no implementation or deployment is authorised by this list.

Sequence the release and authority checks first. Portal and Marketplace remain separate applications. IDs in Dependencies refer to WP001 backlog items; the shorthand 001 means MAX-001. Risk describes the consequence of making the change incorrectly.

## MAX-001 · P0 · Prove release bindings and schedules

**Problem:** Enabled flags can coexist with missing bindings, credentials or paused recovery.

**Required implementation:** Produce a staging readiness record per environment with provider, migration, schedule owner, cost ceiling and last successful synthetic trace; require separate approval to change configuration.

**Dependencies:** Governor-approved staging scope

**Affected paths:** wrangler*.toml; apps/worker/src/{index,scheduled,providers}.ts

**Risk:** High — external cost and unintended jobs

**Acceptance criteria:** Each capability shows configured/disabled/last-success separately; no credentials in outputs.

**Verification:** Compare deployed metadata to manifests; run one synthetic success and one unavailable-provider check.


## MAX-002 · P0 · Rehearse session revocation and ICV recovery

**Problem:** A registry entry or completed demonstration can be mistaken for permission or verified research.

**Required implementation:** Display resolver, executor, session, lease, mode and review evidence from existing workflow detail. Exercise pause and recovery around in-flight work.

**Dependencies:** 001; scoped source fixture

**Affected paths:** apps/worker/src/{routes/research-runtime,research-startup,research-execution,project-orchestration}.ts; tests/integration

**Risk:** High — governed execution

**Acceptance criteria:** Suspended ICV rejected at assignment; revoked session cannot authorise new steps; stale worker cannot overwrite result; demo clearly labelled.

**Verification:** Run restart/replay fixtures and trace execution, result, event and reviewer by ID.


## MAX-003 · P0 · Establish a customer release gate

**Problem:** Synthetic payment success does not establish a production identity, processor or delivery chain.

**Required implementation:** Rehearse OIDC, test checkout, settlement, refund and grant expiry under separate customer identity. Document production adapter decision for owner approval.

**Dependencies:** 001; staging provider and release fixture

**Affected paths:** apps/customer-{identity,payments}; apps/worker/src/marketplace*.ts; apps/marketplace

**Risk:** High — entitlement and money

**Acceptance criteria:** Correct payer can download after settlement; other customer and refunded order denied; no browser payment assertion accepted.

**Verification:** Run acceptance journey then approved staging equivalent using two synthetic customers.


## MAX-004 · P1 · Reconcile memory candidates with durable nodes

**Problem:** <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:aefb3fcb045731ee74ca14af2a1e46a6606aa98c75e7c3ff6ddea7e965d37973 -->

The runtime and HTTP route consolidate separately. A local owner-scoped readback found one persisted node and zero matches for the returned candidate ID.

<!-- /coderabbit-ai-generated:v1 -->

**Required implementation:** Specify candidate versus persistent IDs with current consumers, then propose one owner-scoped write/readback flow; define retry behavior on partial writes.

**Dependencies:** Baseline response contract; no schema change without approval

**Affected paths:** apps/worker/src/{routes/bemax-runtime,bemax/runtime/engine,bemax/memory-graph/graph}.ts; apps/pages/src/api/bemax.ts

**Risk:** High — conversation integrity

**Acceptance criteria:** <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:858208cb104bdee8653309dc9e89a4fd4bd2de21972034b0fd0bafb743a4c064 -->

User-derived nodes reference the durable user message from the correct turn; assistant text is not promoted as user evidence; every ID advertised as durable is readable by its owner only; replay does not duplicate a node.

<!-- /coderabbit-ai-generated:v1 -->

**Verification:** Fault at each persistence boundary, retry, compare history, graph IDs and source messages.


## MAX-005 · P1 · Pilot a workspace-aware companion

**Problem:** HUD and console reuse components, but MainLayout has no companion and navigation can lose context.

**Required implementation:** Add a bounded pilot inside existing layout with route descriptor, role and resource ID; reuse console, shell, status components and standalone route.

**Dependencies:** 004; approved pilot workspace

**Affected paths:** apps/pages/src/{layouts,components/bemax,bemax/routing,pages}; tests/playwright

**Risk:** Medium — UX and context leakage

**Acceptance criteria:** Back, refresh, sign-out and role change retain or clear correct state; no control implies extra permissions; keyboard/mobile equivalent.

**Verification:** Browser walkthrough desktop and 390px; assert focus restore, empty/error/stale states and actor isolation.


## MAX-006 · P1 · Verify one durable core lineage

**Problem:** Request-local replay is sometimes interpreted as durable provenance.

**Required implementation:** Map one sports observation to stable core identity, events and persisted outcome using existing contracts; explicitly label request-only responses.

**Dependencies:** 002; agreed synthetic event fixture

**Affected paths:** max-core/{events,provenance,storage}; apps/worker/src/{icvs/sports,sports-observations.ts}; services/api-gateway

**Risk:** Medium — identity drift

**Acceptance criteria:** After runtime restart the chosen durable trace can be reconstructed; request-only records are never advertised as durable.

**Verification:** Replay known events and compare with D1 result, then test a missing predecessor.


## MAX-007 · P2 · Evaluate retrieval options

**Problem:** Vector and keyword search coexist, but the HTTP chat route constructs only keyword retrieval.

**Required implementation:** Build a consented held-out query corpus, compare ranked evidence and latency and report candidate to Governor before any default change.

**Dependencies:** 004; approved dataset

**Affected paths:** apps/worker/src/bemax/{retrieval,embeddings,context}; apps/worker/test

**Risk:** Medium — privacy and quality

**Acceptance criteria:** Baseline and candidate use identical scoped input, include no-match cases, never return another owner’s nodes.

**Verification:** Report recall at k, false citations, isolation, latency and cost with pinned versions.


## MAX-008 · P2 · Close an offline learning experiment

**Problem:** Stored feedback has no demonstrated lineage to an approved reasoning improvement.

**Required implementation:** Prepare one approved event/attestation/outcome export and signed-off manifest, compare frozen candidate and baseline offline, record release or rejection decision.

**Dependencies:** 002,006,007; licensed data and compute

**Affected paths:** services/beemax-model/{data,eval,schemas,train}; docs/architecture

**Risk:** High — model regression or unintended promotion

**Acceptance criteria:** Disputed/unapproved cases excluded; held-out result, checkpoint digests and Governor decision reproducible; no live writeback.

**Verification:** Rerun evaluator on pinned artifacts, compare cases and metrics; exercise rollback decision.
