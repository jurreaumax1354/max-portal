<!-- coderabbit-ai-generated:v1 -->

# P5 · Existing capabilities, gaps and development boundaries

December 13, 2026 · jurreaumax1354/max-portal · `bc8571ba9a157b0f22030acd225016b7b0950cb8`

[Preparation index](MAX-COGNITIVE-006-PREPARATION.md) · Proposed specification only. No approval, implementation or activation.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e393788532f722c51e5cd69005c63dfcbad5aaed0273fdcbe4df8061b2bbe245 -->

## MASTER-BUILD-001 · Rebase before any experiment · December 13, 2026

**Preparation only.** The spending question below is now a known P4 regression case fixed by a hand-written rule (`ef974dd`). Retire that example as a future treatment. Neither the 42 records nor their paraphrases are a sealed holdout. Preserve the old control and old measurements; a future study needs a newly accepted revision, a separately justified hypothesis and an uncontaminated evaluation. [P5-01](MAX-COGNITIVE-006-P5-01.md) remains unchanged control only. `research-icv` is unassigned. Signed P4 acceptance, effective [D1–D10](MAX-COGNITIVE-006-DECISIONS.md), project owner and Governor signatures and a separate implementation mandate are absent.

### Integration boundaries for the [ordered packages](MAX-COGNITIVE-006-ROADMAP.md)

1. **Capture and qualify (01–02).** Within an approved offline inventory bind grant, project, actor, individual registration, executor version, purpose, source and expiry to each authorized synthetic experience. Reopen original D1 turn and mapping, or assignment, workflow, result, approval and all ancestors. Use `individualReport.projectBaselines` only for the specified project. Reject truncation, missing lineage, duplicates, disputed or replaced facts, revoked grants and later review times. A verified quote is evidence of recording, not consent. Simulation is candidate evidence only. Keep exclusion counts and receipts with the custodian.
2. **Generate and evaluate (03–04).** After separate treatment authority, derive one offline candidate diff from approved training examples; bind its hash, rationale and parent. Independent evaluator freezes split and thresholds before seeing outputs, pairs unchanged and candidate runs with the same authorized inputs, scores missing outcomes and each unit separately and checks unseen families and a later sealed cohort. Apply the [regression and benchmark gates](MAX-COGNITIVE-006-EVALUATION.md). Missing independent labels mean inconclusive. Any isolation or unsupported-claim regression rejects the change.
3. **Recover and decide (05–06).** Seed reconstruction is diagnostic. Reopen durable references in a clean process without reseeding, verify MAX-CORE provenance and replay, then independently measure persistence, generalization, regressions and [reversal](MAX-COGNITIVE-006-REVERSAL.md). Fence retries by run, phase, parent and grant epoch. Quarantine partial output. A signed study verdict does not release a version. Only a later explicit application mandate may select a reviewed immutable version against the exact predecessor after a fresh rights check. Reject stale parents, self-approval and digest drift. On expiry, withdrawal or regression stop use and descendants, invalidate copies under the signed retention schedule, restore only a still-authorized predecessor, and witness restored outputs plus non-resurrection on restart. Otherwise stay disabled.

### P7 · Proposed collaboration after P3 and P5

Start with one reviewed contribution and one named recipient under separate participating-owner and Governor grants. ICVS coordinates through the existing dependency graph, `inputs_bound` event and reviewed result references. BE-MAX presents provenance; each ICV retains its own assignment, opinion, owner and baseline. MAX-CORE verifies replay, not transfer rights. No implied permission across project IDs: an approved export and recipient-specific import must each bind source version, purpose, readers, expiry, withdrawal and digest. No such transfer is enabled here.

Keep conflicting claims attributed side by side. Abstain on disputed premises, route to independent review, and record a reasoned accept, reject or unresolved decision. Compare recipient-only and shared conditions against isolated controls for both units, with held-out tasks and no source regression. On withdrawal invalidate the recipient effect and derived versions, replay the authorized isolated control, and independently verify no reappearance or change to the source identity. Missing separation, reversal or authority stops propagation.

## What would count as improvement?

<!-- /coderabbit-ai-generated:v1 -->

Can BE-MAX improve future decisions from authorized experience, repeatedly, with independent evidence and a demonstrated way back? Test one owner/project and one registered ICV first. Proposed change: a versioned offline query interpretation rule derived from approved corrections. Compare two otherwise identical runs with the same facts and chronology. No user content enters model weights. No live reads or routing changes. A missed free-form spending query motivates the hypothesis; that known case cannot score generalization.

| Claim | Necessary observation | Counterexample that rejects the claim |
|---|---|---|
| Remember | Reopen the original receipt and durable IDs | A new candidate ID on retry |
| Retrieve | Select the authorized source on a later query | A larger memory table alone |
| Apply feedback | Trace a new decision to a reviewed rule and replay without it | The answer changed only because the correction was added to context |
| Improve a capability | Beat frozen control on independent unseen families with equal information | Better performance only on seed paraphrases |
| Persist | Reload the approved candidate in a fresh process and retain the effect on a second sealed time slice | Warm cache, prompt history or access to labels explains the gain |
| Avoid unacceptable regressions | Meet each domain floor, safety invariant and reversal test | Aggregate gain hides owner leakage, missed dissent or one degraded ICV |

This design extends the [architecture assessment](MAX-COGNITIVE-001-EXISTING-ARCHITECTURE-ASSESSMENT.md), [learning assessment](MAX-COGNITIVE-001-LEARNING-AND-ADAPTATION-ASSESSMENT.md), [individual and collective assessment](MAX-COGNITIVE-001-ICV-AND-ICVS-ASSESSMENT.md) and [P5/P7 roadmap](MAX-COGNITIVE-001-DEVELOPMENT-ROADMAP.md). It does not replace their contracts. Paths below use W = `apps/worker/src/`, C = `max-core/`, M = `services/beemax-model/`.

## Component map at the inspection SHA

| Existing component and interface | What can be reused | Missing proof or extension before use |
|---|---|---|
| W `bemax/conversation/turn.ts` ChatTurn.complete/replay; `bemax/memory-graph/graph.ts` hasTurnNodes | Owner, conversation, canonical message, durable ID map and assistant receipt. [P1 contract](../../bemax/CHAT-TURN-PROVENANCE.md) | A quote is not permission or truth. Bind an independent purpose grant to the exact source version. Reject legacy or partial provenance. |
| W `icvs/capability-resolver.ts`, `icvs/continuity.ts` individualReport, `icvs/evaluation.ts` evaluate | Registration, owner-scoped assignment observations, time split, result/review, interruption and recovery. [P2 baselines](MAX-COGNITIVE-003-BASELINES.md) | One assignment per observation. Reject truncated samples; preserve unavailable correctness/calibration. A model label is not a weight digest. |
| W `routes/projects.ts`, `project-evidence.ts` approvedEvidence/completedReceipt/operationHash, `project-orchestration.ts` processProject | Actor-bound review, dependency evidence and immutable receipt recovery. [P3 verification](MAX-COGNITIVE-004-VERIFICATION.md) | A workflow approval permits that step only. Reuse fencing principles without invoking recovery or retrying uncertain effects. |
| W `bemax/evidence/read.ts` readEvidence, `project.ts` projectFindings, `bemax/retrieval/d1-repository.ts` evidence, `bemax/evidence/qualification.ts` terms/memoryFinding/selectFindings, `bemax/reasoning/evidence-answer.ts` evidenceAnswer | Explicit scope before cutoff, source checks, subject expansion before truncation, conflict, exclusion, original citations. [P4 evidence](MAX-COGNITIVE-005-VERIFICATION.md) | Compare query interpretation only inside an isolated evaluation. Do not mutate shared tokenization, eligibility, grammar, answer policy or ordinary chat to obtain a score. |
| W `access.ts` staffIdentity/protectPortal, `session-write.ts` liveWriter, `governance/learning-gate.ts` evaluatePromotion, `governance/approvals.ts` GovernanceApprovalService | Current staff identity, live writes, policy reasons and audit events | Input flags and a recorded validation do not prove reviewer independence or a scoped mandate. `bemax/tools/approval-service.ts` tool approval is not a learning grant. Bind external decisions and reject expired authority. |
| W `icvs/runtime/feedback.ts` applyICVFeedback, `manifold/discovery.ts` PatternDiscovery and `manifold/promotion.ts` PatternValidation | Target-ID check, 4:1 smoothed scores, candidate patterns and validation | Neither smoothed confidence nor a promoted flag establishes sustained improvement. Include failures in sampling. Do not call PatternPromotion. |
| C `provenance/ProvenanceRecorder.ts` record/verify, `simulation/engine.ts` SimulationEngine.exportProvenance, `runtime/recovery/RecoveryPolicy.ts` captureRuntimeSnapshot/restoreRuntimeSnapshot | Event replay, simulation trace and host-owned snapshots | Recorder and snapshot do not persist or govern themselves. Bind artifact, policy, external evidence and fresh authority separately. Replay is not reality validation. |
| C `feedback/sports.ts` summarizeSportsFeedback; `services/sports-v2/telemetry.ts` evaluateCalibrationDrift | Domain replay and settled Brier/drift diagnostics | Do not transfer sports thresholds, join unrelated IDs or infer calibration from unscored confidence. Require aligned outcomes and independent labels. |
| M `schemas/max_core_envelope.py`, `data/build_datasets.py` build/read_shard, `data/rewards.py` assess | Approved event hashes, group and lineage split checks, manifest, grounded outcome scores | No general Worker export. Never coerce chat into a real outcome. Verify approver authority, near duplicates and revocation beyond digest validity. |
| M `train.py`, `model.py` checkpoint/load_checkpoint, `train/train_cpt.py`, `train/train_sft.py`, `train/train_grpo.py`, `eval/icv_bench.py` evaluate | Offline stages and held-out comparison under the [pipeline](../../../services/beemax-model/PIPELINE.md) | A configured digest is not proof of loaded weights. Require artifact custody, matched predictions and recovery evidence. No training or serving in this design exercise. |

## Individual and collective development

All proposed paths inherit the authenticated owner, an explicit project if project-scoped, named consumer, allowed purpose and version. One scope cannot grant access to another. Owner-only conversation context cannot become a project grant. Recipients must independently qualify at read time.

| Boundary | Unit and allowed effect | Required evidence and reversal |
|---|---|---|
| Working adaptation | BE-MAX may use authorized context in one conversation; no durable rule implied | Reopen without context to distinguish temporary adaptation. Drop scratch state on exit. |
| Persistent knowledge | P1 stores statements; P4 retrieves only eligible evidence. Sharing is a scoped read, not a change of competence. | Recheck source and recipient. Withdraw link and verify exclusion; no universal copy. |
| Individual ICV | One registration, executor revision, owner, project and task domain may be nominated for an offline candidate | Compare its own held-out assignments; undo just that candidate. No automatic confidence, routing or registry write. |
| Reusable reasoning pattern | A quarantined rule can be proposed from approved outcomes in that one scope | A separate grant and new test are required for every destination. Remove affected rule versions on withdrawal. |
| ICVS coordination | Compare decomposition, selection or handoff with each ICV frozen. A coordination gain is not a unit gain. | Hold graph inputs constant; count owner approvals, duplicates and recovery. Restore prior coordination policy separately. No operational change here. |
| Collective learning | P7, after P3 and P5: explicitly authorized transfer to a named recipient, never automatic dissemination | Isolated vs shared arm for each unit, source non-regression, disagreement retained and withdrawal verified on every recipient. No cross-owner transfer by default. |
| BE-MAX integrated reasoning | Test final answers and abstention holding units and coordination constant | Only an independent integrated comparison supports that claim. Restore previous query policy; do not attribute a retrieval gain to weights. |
| Cognitive model | Weights, adapters and durable routing changes are outside the first experiment | Separate rights, model validation, loaded identity, clean predecessor and release decision required. Reject inseparable data without a demonstrated reversal plan. |
