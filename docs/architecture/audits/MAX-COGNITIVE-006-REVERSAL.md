<!-- coderabbit-ai-generated:v1 -->

# P5 · Governed lifecycle, checkpointing and proof of reversal

December 13, 2026 · jurreaumax1354/max-portal · `bc8571ba9a157b0f22030acd225016b7b0950cb8`

[Preparation index](MAX-COGNITIVE-006-PREPARATION.md) · Proposed specification only. No approval, implementation or activation.

## Scope and custody

Proposed state transitions for a single offline candidate, using existing artifacts and owner controls. This is a review protocol, not a new service, scheduler or writable state machine. [Input restrictions](MAX-COGNITIVE-006-INPUTS.md) and [decisions](MAX-COGNITIVE-006-DECISIONS.md) apply at every transition. A separate signed mandate is needed before handling any non-synthetic material. Implementation waits for P4 and all Governor decisions.

| Step | Actor and action | Required evidence or stop |
|---|---|---|
| 1 Capture | Source owner nominates an existing experience | Original event, purpose and use grant; never harvest chat by default |
| 2 Prove origin | Custodian resolves owner, project, unit, assignment, actor and version | P1 receipt or exact reviewed P3 chain; reject missing lineage |
| 3 Classify | Domain reviewer applies status and use matrix | Record conflicts, adverse outcomes, exclusions and correction predecessors |
| 4 Check eligibility | Custodian rechecks permissions, rights, time and split | Signed eligibility manifest and old checkpoint; no grant, no use |
| 5 Propose | Author freezes one candidate with parent and specific hypothesis | Artifact digest, rationale, dependencies, anticipated regression, rollback owner |
| 6 Evaluate | Independent evaluator seals paired predictions | Blinded scores, completeness, failure logs and repeat evidence |
| 7 Check regressions | Evaluator and service owner assess every threshold | Signed pass, fail or inconclusive by slice. Stop on a hard breach or unknown. |
| 8 Decide | Governor examines exact artifact and independent disposition | Signed scope, hash, audience, stop and expiry; no blanket or implied consent |
| 9 Apply within grant | Designated operator may load only in a separately authorized isolated comparison | Compare current parent and policy version; record receipt and verify loaded behavior. No serving change. |
| 10 Monitor | Operator reviews authorized fixed-window outcomes | Exposure, drift, cost, access, dissent and missed decisions; no automatic optimization |
| 11 Enforce lifecycle | Custodian revalidates grants and expiry before each use | Current exclusions; stop immediately on missing or expired authority |
| 12 Revoke or roll back | Authorized operator blocks candidate reads/writes and invalidates derivatives | Freeze in-flight attempts, identify clean authorized ancestor and effect ledger |
| 13 Prove reversal | Independent evaluator repeats restored control and negative tests | Behavioral comparison and non-resurrection record; quarantine if uncertain |
| 14 Close | Custodian reconciles every outcome and required disposal | Signed evidence inventory, exceptions, residual effects and permitted audit retention |

## Version and interruption contract

Keep immutable parent/candidate identifiers, content digests, source manifest, approvals, unit/executor and owner/project binding, policy and revocation epoch, code commit, dependency versions, clock, seed, configuration, split, trusted checkpoint, prediction digests and behavior signatures. Store raw material only while allowed. A digest establishes equality, not authorization. MAX-CORE snapshots are host-owned values and do not restore D1, environment policy or provider state. Never roll back current authority with historical bytes.

Define one operation identity from owner, project, unit/version, approved proposal, action and generation. Bind its payload digest to parent, candidate, inputs, policy and decision. Separate apply, revoke and restore operations. For an identical retry return only a completed matching receipt; reject changed payload, parent mismatch or stale epoch. A fresh attempt number is not a new operation. Use a single offline writer with immutable inputs, staged output, verified digest and atomic publication of a local result only. If durable multi-writer execution is later necessary, require demonstrable atomic fencing and receipt storage before authorization. Do not reuse project rows as a learning journal.

| Interruption or race | Safe recovery and test |
|---|---|
| Crash before commit | Discard incomplete output, recheck authority and repeat only pure computation. No external redispatch. |
| Crash after publication, before acknowledgment | Compare recorded digest, receipt and effective state. Replay confirmed completion; if any is missing quarantine and require reconciliation. |
| Duplicate feedback, concurrent apply or expired lease | Deduplicate before counting. Only the current generation may finish. Fence prior writer, reject late results and verify one effect. |
| Revocation during evaluation or rollback | Invalidate queued and in-flight work and derived reports. Rebuild a clean reference under current rights. Never restore withdrawn content. |
| Corrupt parent, unknown external effect, failed restore | Stop all consumption, preserve permitted evidence and escalate. No speculative compensation, silent retry, fallback to another owner or historical recovery. |

## Demonstrate effective reversal

1. Freeze control **A** and its behavior vector for each test: visible IDs in order, scope, qualification, citations and exact quotes, abstention, decisions, allowed effects, cost and latency. Include a discriminating witness where candidate **B** differs. A restore test with no distinguishing case is inconclusive.
2. In a clean authorized sandbox compare A/B, interrupt at each boundary, reload B cold and show its measured effect persists. Record actual loaded versions, not just catalog metadata. Keep P3 receipt counts and downstream authorizations fixed.
3. Block B, discard derived caches and rebuild from the trusted predecessor with the **current** policy and withdrawals. If an old source is now forbidden, construct reference A′ from the allowed remainder; never reauthorize A to reproduce an obsolete answer. If no clean parent exists, quarantine and stop.
4. Replay A′ and restored state from fresh processes. Require exact deterministic decision, attribution, ordering and effect parity, loss of the candidate-only behavior, zero forbidden references, no duplicated effects and retained denials even after another restart. For stochastic components require preapproved paired equivalence margins and uncertainty; otherwise no equivalence claim. Check latency and cost against approved recovery budgets.
5. Trace each removed source through prompts, shards, indexes, weights, backups and downstream recipients. Verify disposal or restricted hold and record witnesses. A snapshot restore cannot prove removal from trained weights; require an independently verified clean build or keep the model unavailable. External side effects remain separate unresolved operations until evidenced.

[Evaluation gates](MAX-COGNITIVE-006-EVALUATION.md) apply to recovery too. Failure to demonstrate either restoration or withdrawal blocks closure and any further use.
