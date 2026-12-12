<!-- coderabbit-ai-generated:v1 -->

# WP003 · Governor recovery controls

Use the existing Portal-OS1 Governor workspace. No separate recovery dashboard or new execution power was added.

| Question | Operator surface / source of truth |
|---|---|
| Which of my sessions are active, expired or revoked? | Security command center → **My staff sessions**. `apps/pages/src/pages/mission-control/components/SecurityOperations.tsx` reads the private owner-only query in `apps/worker/src/routes/security.ts`. Rows are ordered by issuance, 25 per page; snapshots refresh every 15 seconds. An error is not reported as an empty list. Revoking uses the existing idempotent endpoint. No access token is displayed. |
| Is an ICV registered and active? | Existing administration in `apps/worker/src/routes/icv-registry.ts`; resolution in `apps/worker/src/icvs/capability-resolver.ts`. Registration status alone is not a running execution or viable provider. |
| Is research executing or waiting? | Selected workflow → Research Runtime. `ResearchRuntimePanel.tsx` displays the D1 assignment state, retry count, retry time and failure reason. Authority loss gets an explicit Governor-review message. A queued retry timestamp is a minimum, not a promised restart. If the workflow has failed but the assignment is still assigned, use the execution failure as the disposition and escalate the database discrepancy. |
| What needs review or cancellation? | Existing project details and actions in `routes/projects.ts`: project state, per-step state/attempt/failure code, result and event history. Project reads and portfolio list in this path now respect the requesting owner. A different Governor may not read the private execution payload by guessing its ID. The original shared workflow-history/metrics interfaces still expose organization-level operational metadata under their existing permissions. |
| Where did a factory stop? | Existing `factory_runs.status/message`, operation receipts, pending Durable Object projection, compensation status and event records. A blocked status describes the last observed disposition. An actor cannot reset an exhausted stage by receiving a duplicate activation. No automatic takeover is authorized. |

**Change in behavior.** The default project list previously included other Governors' projects; it now lists owned work before applying pagination. Owner isolation does not change catalogue or Marketplace identities. Staff-session audit and factory grant details are restricted to the owner in audit queries/exports and the security summary; aggregate security statistics remain organization-wide. Cross-owner intervention needs an explicit policy and audit design.

**Verification.** Owner-isolation and persisted runtime API tests are listed in the [evidence register](../recovery/MAX-RECOVERY-TEST-EVIDENCE.md). Shared Chromium visited the local security workspace. A local shell rendering is not an authenticated end-to-end browser exercise. No staging, production, or alarm operation took place outside the local fixtures.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:2e43a3599deb15dec422a3cc0c1f7dcc63bf302025430bbed50435a31c49bb9a -->

**Governor decisions.** [MAX-002B](../recovery/MAX-ASSIGNMENT-REVOCATION-RECONCILIATION.md) authorizes the narrow research repair for local verification and PR submission. Historical factory products and unknown external receipts require separate authority. PR approval does not enable schedules or hosted execution.


<!-- /coderabbit-ai-generated:v1 -->
