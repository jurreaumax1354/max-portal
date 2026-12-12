<!-- coderabbit-ai-generated:v1 -->

# ICVS ICV CAPABILITY AUDIT

**WP001 · baseline** `ec1a3eb082491ab10aa0e61cf006e029100747a0`

## Scope

Administrative registrations, the production research/project handlers, the library lifecycle and their evidence boundaries.

## Research execution: one trace through D1

1. Discovery: routes/ecosystem-routing.ts exposes JSON declarations to the Governor. routes/icv-registry.ts administers D1 records. In routes/research-runtime.ts the resolver invokes icvs/capability-resolver.ts: the requested capability must match a known target, its D1 default, role and active ICV registration.
2. Authorisation: the research route requires staffIdentity and Governor role; mutations require an idempotency key. Production mutations additionally need an issued session and enabled research runtime. A registry status is not an execution credential.
3. Assignment: explicit resolve/assign/accept endpoints and the startup job are separate paths. research-startup.ts leases a job, checks live session, workflow state and active registration, writes research_resolutions → icv_assignments → research_acceptances → research_executions. Unique keys, state predicates and D1 triggers constrain replay.
4. Execution: research-execution.ts renews a five-minute lease (one-minute heartbeat). Research mode requires a bound ResearchSource; search and summarize produce source-bearing payloads. Default demonstration mode writes a labelled empty finding set. A transient failure sets last_error and next_retry_at with backoff; fifth failure ends the attempt. Lost owners cannot commit under an expired lease. Recovery requires a subsequent invocation.
5. Result: workflow_results associates payload, summary, hash, workflow, execution, assignment, actor, ICV and origin. The detail endpoint joins events, assignments, startup and result. Completing the workflow requires a Governor review reason in research_reviews. Hash/lineage and state tests verify attribution and lifecycle; the summary is not thereby independently established as fact. No universal separate-reviewer requirement demonstrated.

Source paths above are relative to apps/worker/src/. See tests/unit/capability-resolver.spec.ts, tests/integration/research-runtime.spec.ts, research-startup.spec.ts and tests/acceptance/connected-project-services.spec.ts. These paths are INTEGRATED and VERIFIED for the covered local fixtures. Production research is BLOCKED by the checked-in flags and absent approved source; cron recovery is unscheduled.

## Capability matrix

|Declaration / unit|Execution evidence and limit|Status|
|---|---|---|
|research-icv|Bound source or explicit demo; result and review as above.|INTEGRATED; VERIFIED locally|
|analysis-icv, writer-icv, review-icv|Project DAG reads parent results; project-orchestration.ts calls PROJECT_ICV_EXECUTOR. project-icv-gateway.ts checks and shapes requests; embedded-project-icv.ts constructs a binding only after provider/budget checks. Three attempts per step; commit fenced by lease and session. Model-generated review is not independent human approval.|INTEGRATED; VERIFIED with synthetic services; deployment unverified|
|executive-icv, planning-icv, simulation-icv, governance-icv|Named in registries/icvs/index.json; not in the four-target resolver. Standalone MAX-SIM and governance handlers do not establish execution under these IDs.|IMPLEMENTED declarations; generic dispatch BLOCKED|
|Sports ICV|icvs/sports/SportsService.ts instantiates core Kernel, subscribes to game events, replays provenance, returns REQUEST_ONLY.|INTEGRATED; VERIFIED for local replay|
|ICVExecutionService|icvs/runtime/{registry,lifecycle,execution,feedback}.ts: in-memory registration → training → validation → certification → deployment, then explicit handler binding. Handler returns output/confidence; catches handler failure. No durable result, actor permission check or timeout in execute itself.|IMPLEMENTED; do not substitute for governed Worker endpoint|
|ICVSBridge|Root icvs/index.ts describes an Inter-Component Verification Service; frame signature uses simulateEdgeHash. This is a different meaning of ICVS; structural checks do not authenticate an executor.|IMPLEMENTED|

## Governance decision

Use the existing D1 registry as the administrative authority for the production workflows. Surface **declared**, **active**, **executor configured**, **last verified result** separately. Preserve the distinction between an explicitly confirmed Governor command and direct role-authorized workflow APIs. Verify revocation across start, in-flight result and review before extending execution permissions. Do not enable timers as an audit side effect.
