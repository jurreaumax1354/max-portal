<!-- coderabbit-ai-generated:v1 -->

# WP003 · Interrupted execution and recovery

The existing state machines are preserved. The terms below are interpretations of persisted fields, not new database enum values.

| Operational state | Evidence | Permitted next action |
|---|---|---|
| Queued / authorized | Research startup pending; accepted assignment plus authorized execution event. Project plan alone is not authorization. | Claim only under current original authority, active capability and ready dependencies. |
| Running | Execution is running and the current lease has not expired. | Current owner can renew or persist, subject to session/capability/workflow fences. |
| Interrupted / recovery pending | Expired lease, or a released assignment and due retry timestamp. Project: pending-due or running-expired step. | Revalidate, then atomically claim; concurrent claims cannot both commit. |
| Recovering | New lease and recovered-start or step-reclaimed event. | Reuse stable operation identity; a late prior owner cannot replace a later result. |
| Completed / review | Immutable research result, or project result awaiting explicit Governor review. | Replay the existing result or request review. Completion of one step does not approve a dependent step. |
| Failed / revoked | Research terminal failure and `AUTH_004` when original authority is lost; project pauses on lost authority; factory persists a blocked disposition. | No automatic replacement session. A project owner can explicitly resume under fresh authority where the existing state machine permits. |
| Cancelled | Existing project cancellation transaction and child workflow/step statuses. | No claim/commit to a cancelled project. Inspect the existing event history. |

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9b4257976012f2204e03c2b44b783d9d86e679900ddec030f2390a9bd5920ef7 -->

**Failure policies.** Research startup: two-minute lease, three attempts. Research execution: five-minute lease, five attempts, 5/15/30/60-second local minimum backoff, subject to upstream retry hints. Project steps retain two-minute leases and three claims with 5/15-second minimum backoff for retryable reads. [P3 coordination and recovery](MAX-COGNITIVE-004-RECOVERY.md) limits external dispatch to a first claim, fences unknown outcomes and permits local replay of matching receipts only. Scheduled compensation attempts reconcile evidence only. Paused schedules do not guarantee delivery.


<!-- /coderabbit-ai-generated:v1 -->

**Factory and partial persistence.** The existing per-product Durable Object journals transitions before projecting them to D1; projection is an idempotent D1 batch. A stage now charges each alarm delivery before external work. Five deliveries at the same stage exhaust the budget. The actor retains an unfinished journal, records a blocked run and disarms its alarm. Re-delivering activation does not renew that budget. A provider timeout is an unknown external outcome: inspect its operation receipt before manual reconciliation. Compensation claims are capped at five and report exhaustion rather than renewing forever. Source: `apps/worker/src/{factory,execution,factory-authority}.ts`. New local alarm tests cover exhaustion and duplicate activation; a full hosted interruption or compensation was not tested.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9fbd2baa4fdd3a116066991a76fde11eb99fc19de8f101edf1dcde6dbaa91842 -->

**Released research retries.** [MAX-002B](MAX-ASSIGNMENT-REVOCATION-RECONCILIATION.md) adds one guarded `assigned → failed` edge in 0052 for a proven revoked issuer. It also blocks reopening that work, including revoked in-flight failures. Before 0052, after downgrade, or when evidence is incomplete, the assignment may still say `assigned` despite terminal execution failure. Escalate discrepancies; never fabricate a running claim.


<!-- /coderabbit-ai-generated:v1 -->

**Runbook.** Keep hosted schedules paused. Compare authority, workflow, assignment, lease and result before manual action. If revoked, cancelled, exhausted, ambiguous, or already completed, do not resubmit. Preserve D1 events and the DO journal. Escalate a stranded assignment or ambiguous provider receipt to its owner. Rolling back application code would remove write fences: drain/freeze all affected workers and alarms and preserve evidence before any separately approved rollback. No hosted rollback or production rehearsal was attempted. See the [test evidence](MAX-RECOVERY-TEST-EVIDENCE.md).
