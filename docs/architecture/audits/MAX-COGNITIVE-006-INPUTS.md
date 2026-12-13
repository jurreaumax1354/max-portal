<!-- coderabbit-ai-generated:v1 -->

# P5 · Input eligibility, retention and withdrawal

December 13, 2026 · jurreaumax1354/max-portal · `bc8571ba9a157b0f22030acd225016b7b0950cb8`

[Preparation index](MAX-COGNITIVE-006-PREPARATION.md) · Proposed specification only. No approval, implementation or activation.

## Decision procedure

This is a proposed use contract, not permission to collect. Follow [the component map](MAX-COGNITIVE-006-ARCHITECTURE.md) and [decisions D1–D4, D7, D9–D10](MAX-COGNITIVE-006-DECISIONS.md). The operator must supply a signed purpose, owner and project, specific unit and version, consent or license, source and approval digests, role, authorized uses and partition, expiry, removal obligations and reviewer. Require the intersection of applicable grants at capture, export, evaluation, application, reload and every use. Missing, ambiguous, disputed, incomplete or expired authority means exclude and record a permitted reason only. An evaluation-only grant never permits candidate development.

Reconstruct the canonical owner receipt or source chain, check actor and live authority, enforce consistent explicit project labels and links, verify review chronology and non-revocation, then evaluate status. Deduplicate using owner, project, source version, purpose and feedback identity. Reject payload changes under the same identity. Freeze accepted and rejected counts; changing classification creates a successor, not a rewritten historical decision.

## Input matrix

No row grants persistent influence today. **Candidate** means only a future, separately approved offline proposal. **Model route** means an additional D7 decision and compliance with the existing model pipeline, never direct weight updates.

| Source and controlling owner | Evidence and permissible future use | Required examination | Retention and withdrawal | Persistent model influence |
|---|---|---|---|---|
| Governor feedback on an owned turn | Verified receipt proves wording only. Specific corrected target may motivate a candidate. | Owner confirms meaning; independent adjudicator checks target and scope. | Purpose term only; invalidate rules on withdrawal or replacement. | No direct use; only a separately eligible chain. |
| Reviewed ICV execution | Assignment owner and unit; require approved result, matching receipt, provenance and final state. Compare successful and failed outcomes. | P3 owner and independent outcome evaluator. Timeout alone is not an ability label. | Respect assignment and source limits; retract dependent examples on revocation. | Model route only with separately verified permitted outcomes. |
| Independently evaluated task | Evaluator controls sealed labels; task owner controls evidence. Score only in designated split. | Independent adjudication, conflict disclosure and split audit. | Sealed until authorized disposal; invalidate affected score and reseal new cases if compromised. | Never from protected holdout. |
| Verified correction | Owner and governed evidence custodian; explicit successor and retired predecessor. Eligible successor may support candidate. | Reconcile both sides including hidden successors; verify factual target independently. | Remove predecessor from use, retain minimum permitted chain. Reevaluate successors when withdrawn; never reinstate by default. | No direct use. |
| Provenanced research | Project owner and rights holder; approved sourced result, freshness, licenses and claim-to-source match. Low confidence remains visible. | P3 review plus independent source check; require permission for each derived use. | Earliest applicable expiry; withdraw descendants on source removal. | Only separately approved model route; no inference from publication. |
| Simulation or replay | Producer and unit owner; hypothetical or consistency evidence only. Stress tests, not factual labels. | Check seed, causal trace and version. Require matched real outcome and ICV attestation for outcome learning. | Bound by scenario and source grants; invalidate affected traces. | Never alone; verified chain only. |
| Licensed institute corpus | Rights holder and trusted exporting administrator. Existing approved corpus path only. | Verify event, digest, license, use, document grouping and split. | Honor license and removal terms, quarantine affected shards. | CPT route only under separate D7; excluded from first experiment. |
| Unverified claim, speculative hypothesis or candidate | Origin owner; uncertain. No positive learning target. | Only separately permitted synthetic negative tests; review before reclassification. | No new raw retention by default; remove derived negative fixtures when required. | No. |
| Conflicting or disputed evidence | All affected owners; conflict calls for abstention, not majority truth. | Independent resolution with source evidence and a new decision. | Quarantine all affected derivatives; respect each deletion right. | No. |
| Expired, superseded, revoked or unavailable | Original authority controls; exclude even if cached or previously approved. | Custodian verifies withdrawal and applicable audit duty. | Deny first, trace and dispose; retain minimum lawful proof only. | No; block affected versions pending clean replacement. |

Existing [pipeline contracts](../../../services/beemax-model/PIPELINE.md) are additional restrictions. A simulation, attestation and verified outcome must match correlation, cause, subject, partition, group and stage approvals. SFT requires a passing attestation and delta at least −0.05. GRPO can include verified failures. These are dataset eligibility rules, not permission to train or P5 acceptance thresholds.

## Retention and revocation specification

For each class below the Governor and responsible custodian must approve purpose, permitted fields, store and readers, clock origin, duration or event, review date, deletion deadline, backup treatment and any mandatory hold. **No period is set here.** Missing terms block new retention. A P5 refusal does not alter the current P1 retention contract.

| Class | Proposed limit | Disposition evidence |
|---|---|---|
| Working state and prompt excerpts | In-memory for the approved operation only; do not extend into training logs | Check scratch, caches and traces for residual payload |
| Authoritative memory, reviews, receipts and provenance | Keep under original service rules; prefer scoped references to copying | Owner records custody, corrections and applicable restrictions |
| Experience extracts, labels and partitions | Separate development, blinded evaluation and audit access; stop at earliest grant limit | Reconcile case IDs, manifests, derived statistics and copies |
| Patterns, features, indexes, checkpoints and backups | Inherit strictest source restriction; no indefinite retention from aggregation | Block reload and restoration of invalid versions; deletion or clean rebuild receipt |
| Audit and reversal evidence | Separate minimum approved metadata from content; hashes and stable IDs can still be sensitive | Retain permitted decisions, counts, version references, exceptions and disposal receipts, never an undeclared raw archive |

On revocation, expiry or deletion: authenticate request; freeze consumption and queued work before cleanup; enumerate descendants from the authorized manifest, including shared copies, replicas, caches, scores and model versions. Recheck at commit and invalidate in-flight results. If lineage is incomplete, quarantine the entire affected scope. Delete where authorized, restrict any required hold to its custodian, and record outstanding backup purge dates and restore-time exclusion. Rebuild only from still-authorized material; a deleted file does not unlearn a weight. Require negative reads and restart tests under [the reversal protocol](MAX-COGNITIVE-006-REVERSAL.md). A missed deadline, missing evidence or competing obligations escalate to the Governor and data custodian, with use still blocked.
