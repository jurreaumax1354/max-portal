<!-- coderabbit-ai-generated:v1 -->

# Dependency-aware cognitive development roadmap

MAX-COGNITIVE-001 · `d5c5e12` · [Architecture](MAX-COGNITIVE-001-EXISTING-ARCHITECTURE-ASSESSMENT.md) · [Matrix](MAX-COGNITIVE-001-CAPABILITY-MATURITY-MATRIX.md) · [ICVs and ICVS](MAX-COGNITIVE-001-ICV-AND-ICVS-ASSESSMENT.md) · [BE-MAX](MAX-COGNITIVE-001-BEMAX-ASSESSMENT.md) · [Learning](MAX-COGNITIVE-001-LEARNING-AND-ADAPTATION-ASSESSMENT.md) · [Verification](MAX-COGNITIVE-001-VERIFICATION-REPORT.md)

**Decision requested: approve P1 as a separate implementation package.** The shortest useful experiment starts with a traceable memory, because even a correct answer cannot demonstrate learning if the supporting record cannot be recovered. P2 can begin with identity analysis alongside P1. Establish evaluation baselines before changing behaviour. New authority, external contracts, operational recovery and training on real data each need separate decisions.

## Gap register

The class number follows the programme taxonomy. Matrix IDs carry source, consumer, evidence and environment. Each row states the intervention needed; an absent link is not a reason to duplicate a registry.

| Class | Gap and evidence | Intervention / destination |
|---|---|---|
| 1 Missing foundation | K1, I5, G2: no common trace from administrative unit through executable version to retained experience | Complete attribution using existing identifiers; decide any genuinely absent version field with owners, P2 |
| 2 Incomplete implementation | I5–I6: lifecycle transitions and metrics lack demonstrated development criteria | Complete existing lifecycle evaluation, P2 |
| 3 Unconnected capability | K2–K3, H2, D2: local messages, summaries and approved offline inputs stop at different boundaries | Connect only an explicitly selected consumer and approved source, P3/P5/P7 |
| 4 Integration defect | B3: returned and saved memory identifiers diverge | Correct existing route and contract tests, P1 |
| 5 Inconsistent state or data | B4, I2: conflicting memories can coexist; repeated target mappings can drift | Add supersession and parity checks; no current target mismatch asserted, P2/P4 |
| 6 Missing learning feedback | I6, E2, G2: decisions and drift lack measured subsequent effect | Connect reviewed outcomes to offline comparison, P5 |
| 7 Verification gap | C1, E1, D4: confidence and structural checks do not measure factual accuracy | Add independent retrieval and reasoning evaluations, P4/P5 |
| 8 Memory/provenance | A1, B1–B5, K4: source scope, retention and recovery differ | Correct attribution; define retention, conflict and expiry policy, P1/P4 |
| 9 Operational reliability | I4, G1: lost executor response leaves original MAX-MEDIA outcome uncertain | Reconcile with owner before recovery; test interruption, P3 |
| 10 Permission dependency | F2–F3, D1: evidence access, unattended activity and promotion need authority | Governor decision; default to proposals only, P5/P6 |
| 11 Scale concern | B2, I6, D2: substring search, rolling samples and in-memory dataset build | Measure latency, omissions and memory at representative sizes before indexing or batching, P2/P4/P5 |
| 12 Evidence gap | K5, E3, H1: producer identity, loaded weights and independent review unknown | Obtain versioned owner evidence and record unknowns, P3/P4/P5 |

## Packages and exit gates

### P1 · First priority · BE-MAX turn provenance

Owner: BE-MAX Worker and Pages maintainers. No prerequisite beyond approval. Trace `apps/pages/src/api/bemax.ts` and `apps/worker/src/bemax/runtime/runtime.ts` response semantics. Capture the actual appended user message in `routes/bemax-runtime.ts` under Worker source. Use that ID for extraction and return the canonical IDs produced by `MemoryGraph.addNode` for successful saves. Preserve the optional response shape, role filtering, history bounds and write fences. If a consumer requires temporary IDs, resolve compatibility before changing semantics. Do not infer links between old nodes or backfill history.

**Exit:** add a failing integration case first. For two interleaved turns, every returned ID resolves to exactly its owner's node and correct input; another owner sees none. Short input yields no invented memory. Cover failed inference, partial write, retry, revoked session and reload. Document any orphaned input and prove retries do not duplicate a completed write. Re-run memory, chat, isolation and contract suites. Stop if a schema or authority change is needed.

### P2 · High · Individual continuity and baseline

ICVS and core maintainers can map identity now; use P1 before linking personal evidence. Reconcile declaration, D1 target, role, assignment, handler/model version and result without equating deployment states. Start with research. Separate execution failure, missing evidence and human rejection. **Exit:** compare resolver/plan/gateway targets including the research exception, reject stale or suspended bindings, reconstruct one unit's history after restart without starting it, and reproduce a fixed evaluation with positive, negative and disputed examples. Report lost samples beyond the process window.

### P3 · High · Reviewed coordination and recovery

ICVS and service owners, after P2 identity mapping. Trace a MAX-LAYER parent through review and child consumption. Test owner isolation, duplicate delivery, lease loss, revocation, stale reply and disagreement. **Exit:** one accepted result per operation, rejected parents never advance, and unresolved outcomes remain visible with reconciliation IDs. Obtain executor records for the historical incident separately. A retry, receipt contract or new cross-host transport requires its own authorization.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0e6c4d5114af28330279f888fb8cd5ad23db2b2121979af661c7e0eec327854e -->

### P4 · Evidence-aware BE-MAX · local implementation

[Discovery](MAX-COGNITIVE-005-ASSESSMENT.md) and [verification and risks](MAX-COGNITIVE-005-VERIFICATION.md). The read-only chat path checks P1 receipts and P3 approvals and reports conflicting, historical and incomplete evidence. The synthetic comparison leaves a paraphrase miss and a cut-off conflict member. Next: obtain independent labels and service-owner rules for attribution, freshness, retention, project binding and scope size. Validate on an approved representative sample before expanding access or asserting field performance. Resolve outstanding CI and review separately. [P5 preparation](MAX-COGNITIVE-006-PREPARATION.md) defines the offline reversal gate.


<!-- /coderabbit-ai-generated:v1 -->

### P5 · Gated · Measured learning

Model service, ICVS and independent evaluator, after P2–P4. Governor selects permitted data, reviewers, baseline, regression limits and reversal authority. Use the existing envelope, approvals, split checks and benchmark on a single authorized unit. **Exit:** meet the existing benchmark gate, independent task criteria and predeclared per-domain regression limits; reproduce after reload, reject contaminated or disputed cases and restore the prior artifact and behaviour. Include failed cases and resource measurements. Keep any promotion or serving change separate.

### P6 · Proposal work can follow P4 · Bounded initiative

Portal and BE-MAX owners trace one attention signal to a proposed objective, evidence, required capabilities, cost, stop condition and Governor disposition. **Exit:** duplicate/stale signals do not launch work; denial, cancellation and revocation stop progress; a separately accepted investigation reports its outcome. Use current operations only. Learned prioritisation depends on P5. Any unattended reversible operation requires an explicit Governor scope, budget, expiry and intervention decision first.

### P7 · After P3 and P5 · Collective development

Participating ICV owners and Governor select one reviewed finding for another existing unit. Preserve source identity and recipient attribution, record disagreement and withdrawal. **Exit:** compare isolated and shared runs on held-out cases per unit, demonstrate retained benefit without source regression or owner leakage and reverse only the shared effect. No general propagation unless independently approved.

After the first approved package, reconcile the [existing programme roadmap](MAX-IMPLEMENTATION-ROADMAP.md) and resume the Portal-OS1 panel walkthrough with fresh role, context, evidence and intervention checks. This document neither activates that work nor records those panels as passed.
