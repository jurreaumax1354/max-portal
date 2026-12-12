<!-- coderabbit-ai-generated:v1 -->

# MAX COGNITIVE ARCHITECTURE AUDIT

**WP001 · baseline** `ec1a3eb082491ab10aa0e61cf006e029100747a0`

## Scope

Fifteen cognitive processes, from console input to Governor review. Paths below are relative to apps/worker/src/ unless prefixed with services/ or tests/.

## Process evidence

“Fixture” refers to the repository tests, not a live inference provider. Test filenames without directory prefixes are in apps/worker/test/. The status applies only to the particular process described.

| Process / status | Entry point → input and output; persistence | Verification and missing link |
|---|---|---|
| Perception · INTEGRATED | routes/bemax-console.ts receives staff message, conversationId, optional webSearch; sports-observations.ts records domain observations. | workers-ai-chat.test.ts; no general cross-domain sensor stream into chat. |
| Context · INTEGRATED | reasoning/context-reasoner.ts assembles up to 20 context items plus six truncated recent messages; builds a prompt, transiently. | workers-ai-chat.test.ts; route does not receive a typed Portal workspace context. |
| Memory · INTEGRATED | conversation/repository.ts stores owner conversations and messages. retrieval/d1-repository.ts searches label/content by substring and owner, newest first (≤100). memory-graph/graph.ts writes nodes. | bemax-conversation-isolation.test.ts, bemax-memory-search.test.ts; optional embeddings not injected in chat. |
| Evidence · INTEGRATED | bemax/web/search.ts → optional web sources; evidence/attribution.ts filters evidence nodes; assistant metadata retains supplied web sources and memory IDs. | exa-web-gateway.test.ts, domain-reader.test.ts; source selection is not claim verification. |
| Reasoning · INTEGRATED | runtime/engine.ts → ContextReasoner → routeProvider; response + evidence IDs + mean evidence confidence. workers-ai-inference.ts books cost and call accounting in D1. | workers-ai-provider.test.ts, workers-ai-budget.test.ts; confidence is not calibrated answer accuracy. |
| Planning · IMPLEMENTED / INTEGRATED for projects | orchestration/planner.ts splits goal into bounded text steps. project-plan.ts and routes/projects.ts validate explicit dependency plans and persist project steps. | tests/unit/project-plan.spec.ts; chat does not automatically translate a goal into an approved DAG. |
| Coordination · INTEGRATED | project-orchestration.ts resolves ready steps, supplies parent outputs to named ICVs and writes orchestration_results. | tests/integration/project-orchestration.spec.ts; scope limited to accepted capabilities. |
| Bounded action · INTEGRATED | routes/bemax-commands.ts parses allowlisted grammar; writes require actor-owned expiring proposal, confirmation and claim; routes existing operation and records result. | bemax-commands.test.ts; not a general purpose model tool loop. |
| Outcome verification · INTEGRATED by domain | research-runtime review with reason → research_reviews; sports replay checks deterministic state. | tests/integration/research-runtime.spec.ts, sports-icv.test.ts; no common independent truth evaluator. |
| Feedback · IMPLEMENTED / INTEGRATED in sports | icvs/runtime/feedback.ts returns updated scores/IDs; sports accuracy compares recorded predictions with settled games. | tests/icv/lifecycle.spec.ts and sports tests; these are different signals with different durability. |
| Experience-based learning · BLOCKED as a general loop | memory consolidation stores candidate summaries. services/beemax-model/data/ prepares offline datasets; no demonstrated promotion from chat experience to approved training record. | No end-to-end experience → improvement acceptance result. |
| Cognitive evaluation · IMPLEMENTED offline | services/beemax-model/eval/icv_bench.py takes baseline and candidate predictions plus held-out shard and checkpoint digest; compares exact case coverage and outcome metrics. | services/beemax-model/tests/ covers pipeline contracts; no deployed candidate-vs-baseline metric measured here. |
| Adaptive reasoning · PLANNED beyond retrieval | Different history and evidence change the prompt; no observed versioned policy update caused by verified outcome. | No measured improvement over fixed baseline; distinguish personalization from policy change. |
| New methods · IMPLEMENTED offline | services/beemax-model/train/ contains CPT, SFT and GRPO experiments; artifacts are checkpoints; serving/gateway is separate. | No production weights, training corpus, evaluation report or authorised rollout verified. |
| Governor oversight · INTEGRATED | routes/research-runtime.ts returns events/result for review; routes/bemax-commands.ts persists proposal/decision; Mission Control presents workflows. | bemax-commands.test.ts, tests/rbac/permissions.spec.ts. No system-wide cognitive-method promotion flow evidenced. |

## Learning boundary and recommended experiment

Stored messages/nodes → owner-scoped retrieval → prompt/context → response is a working information loop. Execution → attributed result → human review exists for research. Settled sports results and in-memory ICV feedback are observed experience. Offline curated data → reward evaluation → candidate checkpoint is a third path. A case ID does not currently establish that a specific chat, verified result, training signal, changed reasoning method and authorised release are the same lineage.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:cd3579183649fc2d4884770fc70b9a190a440656cbfba330fa4b61f4c7c10af4 -->

Record one consented synthetic case, independently score it, freeze a held-out comparison, and report candidate vs baseline to the Governor. Keep any decision to change a prompt, model, permission or architecture separate and versioned. An offline experiment establishes neither live adaptation nor subjective awareness.

## The missing handoff has concrete endpoints

Under apps/worker/src/, governance/learning-gate.ts validates minimum confidence, evidence count, peer-review and reality-validation flags. governance/approvals.ts can record the decision in governance_audit_events; manifold/promotion.ts can remove quarantine from a matching evaluated pattern. Source search found definitions and shared validator imports but no live route instantiating GovernanceApprovalService or PatternPromotion. The flags are inputs to the library; no independent review identity or authority to deploy weights follows from them.

services/sports-accuracy/service.ts is a stronger example of outcome capture: settleGame requires a final score, computes margin/total/error and persists grading including Brier score. That domain metric is not automatically a learning target for BEEMAX. services/beemax-model/PIPELINE.md specifies an externally approved event export; its dataset builder checks digests, group/split and simulation → attestation → outcome lineage. The document explicitly says the Portal Worker does not emit this export. Approval provenance, redaction and licensing precede the builder. Neither the console nor the promotion helper closes that gap.

In the process table, context, conversation, memory, retrieval, runtime, reasoning, orchestration and provider subdirectories refer to apps/worker/src/bemax/ (the HTTP route files are in its sibling routes/ directory).

<!-- /coderabbit-ai-generated:v1 -->
