<!-- coderabbit-ai-generated:v1 -->

# Reviewed ICV coordination and interruption recovery

[Discovery](../audits/MAX-COGNITIVE-004-ASSESSMENT.md) · [Verification](../audits/MAX-COGNITIVE-004-VERIFICATION.md)

## Trace and decision boundary

Use the existing owner Governor project detail in the original D1 partition. Follow project and correlation → step (the project execution key) → workflow, assignment and ICV → `inputs_bound` event → immutable result and `review_recorded`. The event captures the claim ordinal across retry resets, current attempt, known operation status/hash and each parent’s step, workflow, assignment, ICV, result and review IDs. It proves input selection, not remote consumption. No lease or session token is copied. Research executions keep their own IDs and 0052 revocation proof. MAX-CORE replay and BE-MAX conversation links do not grant authority.

A stored result completes the assignment only. Review requires the matching result event, owner, workflow, completed assignment, object payload and consistency with any local operation. The owner records approval or rejection with a reason. Only approved completed parents may feed a child. Missing evidence blocks review (409); a falsely completed dependency fails with `HANDOFF_INCOMPLETE`. Final review independently checks all stages. These are lineage gates, not independent factual verification.

A rejected result stays immutable. To request new work, the same Governor can supply `reworkOf` (the rejected result ID) alongside a new plan in `POST /api/projects`, with a fresh request key. The queued project records `rework_requested` with the prior correlation, project, step, assignment, workflow, ICV, result and review. Replaying the key returns the same plan. Start and review separately. No draft, eligibility or execution authority transfers. A missing, foreign or non-rejected reference returns 404.

## Recovery contract (supersedes earlier retry guidance)

- Loss of project authority pauses and releases work. A fresh Governor session can resume coordination but cannot establish an external outcome. Leases fence claims, gateway persistence and result commits. Suspended targets and inconsistent workflows fail closed. Research source reads retain bounded retries. No automatic recovery of a terminal revoked research assignment.
- Project executor: only a first claim can initiate a POST. An expired or interrupted claim, including a pre-upgrade claim, may only read a completed immutable 0035 receipt locally. Match the canonical request hash, all identities and response shape. A positive match restores a draft to **review**. Absent, pending, mismatched or uncertain evidence requires reconciliation. Manual retry can reopen a pre-claim failure or attempt local receipt recovery; it never authorizes another external operation. A 503 or timeout fails with `RECONCILIATION_REQUIRED`; do not use a new key. Concurrent or late replies cannot replace a stored result.
- Factory: `worker_operations` admits one external invocation. A pending 202 is not permission to POST again. Local projection may reuse validated evidence. The compensation reconciler has no outbound authority. Its bounded job attempts inspect a recorded reversal, never invoke it. A binding, rejection or elapsed timer cannot substitute for authorization.

### Required incident evidence

| Question | Required record |
| --- | --- |
| Which operation? | Original partition, owner, project/step or product/run/worker, request fingerprint, target and attempt history. |
| Did it occur? | Service-owner ledger or validated receipt for the exact request, including affected resources and time. Missing local data means unknown. |
| Could it duplicate? | Document original effect and duplicate risk. Recovery here only reads stored evidence; no second external invocation. |
| Which action is authorized? | Local projection only. Any external reconciliation or reversal requires a separate target-specific approval and service contract. |
| Who decides? | The owning Governor records the decision and reason; the service owner provides independent operation evidence. An ICV cannot self-approve. |
| What closes it? | Matching verified receipt and projection, result ID and Governor review; for a reversal, matching approval/run, build artifact, both digests, reversal flag and HTTPS receipt. Record residual effects separately. |

If any required fact is unknown, keep the failure, pause or blocked record and escalate to both owners. Never infer no effect from cancellation or lease expiry. The original MAX-LAYER incident remains open. Obtain its IDs, executor logs and billing/effect evidence. No generic incident-closing write or external retry is authorized. Before rollout reconcile historical claims, assess loss of POST polling with service owners, and establish a separate compensation grant and receipt ingestion policy. Freeze old workers before rollback; earlier code can redispatch. No schema change is required.
