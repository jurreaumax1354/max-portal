<!-- coderabbit-ai-generated:v1 -->

# Capability maturity and evidence matrix

MAX-COGNITIVE-001 · `d5c5e12` · [Architecture](MAX-COGNITIVE-001-EXISTING-ARCHITECTURE-ASSESSMENT.md) · [ICVs and ICVS](MAX-COGNITIVE-001-ICV-AND-ICVS-ASSESSMENT.md) · [BE-MAX](MAX-COGNITIVE-001-BEMAX-ASSESSMENT.md) · [Learning](MAX-COGNITIVE-001-LEARNING-AND-ADAPTATION-ASSESSMENT.md) · [Roadmap](MAX-COGNITIVE-001-DEVELOPMENT-ROADMAP.md) · [Verification](MAX-COGNITIVE-001-VERIFICATION-REPORT.md)

Each row is a bounded claim. **IMPLEMENTED** = source exists; **CONNECTED** = named consumer uses it; **OPERATIONAL** = observed execution in the named environment; **VERIFIED** = that execution passed the stated criterion. VERIFIED includes local OPERATIONAL for that criterion only. **PARTIAL** = incomplete; **EXPERIMENTAL** = exploratory; **PLANNED** = specified only; **UNKNOWN** = insufficient evidence; **BLOCKED** = named prerequisite missing. Multiple states refer to different parts of a row. No hosted maturity inferred.

Source prefixes: W `apps/worker/src/`, B `apps/worker/src/bemax/`, P `apps/pages/src/`, K `max-core/`, M `services/beemax-model/`. Test prefixes: T `apps/worker/test/`, U `tests/unit/`, X `tests/integration/`, C `max-core/test/`, Y `services/beemax-model/tests/`. Test names include extensions. T/U/X and Pages = local Vitest with isolated Worker fixtures where needed; C = local Node; Y = local synthetic Python. S = static inspection, no direct behavior test credited. P1–P7 refer to the roadmap, which classifies each gap and its remedy.

## Foundations and cognitive organisation

| ID · capability / owner | Source · dependency → consumer and observed boundary | State · test or inspection | Limitation → development |
|---|---|---|---|
| K1 Identity/object state · MAX-CORE | K `objects/UniverseObject.ts`, W `icvs/sports/SportsState.ts` · identified game → object registry before event | VERIFIED T `sports-icv.test.ts` | No general object-to-experience join → P2 |
| K2 Events and messaging · MAX-CORE | K `runtime/KernelContext.ts` · shared kernel → subscriber and named recipient | VERIFIED C `coordination.test.ts` | Process-local delivery; no durable cross-host receipt → P3 |
| K3 Simulation provenance · MAX-CORE | K `feedback/sports.ts` · recorder → replayable game summary with source IDs; rejects tampering | VERIFIED C `integration/sports-feedback.integration.test.ts` | No Worker consumption of this summary traced → P4 |
| K4 Restart · MAX-CORE | K `runtime/recovery/RuntimeSnapshot.ts` · factories and snapshot → restored state without starting ICVs | VERIFIED C `recovery.test.ts` | Host must supply persistence; no resumed authority → P2 |
| K5 Inference lineage · BE-MAX/core | K `events/BemaxInference.ts` → W `providers.ts` validates event from adapter | CONNECTED S | Event does not attest loaded weights → P5 |
| I1 Registration · ICVS | W `routes/icv-registry.ts`, `services/icv-registry/transitions.ts` · D1 → audited status changes | VERIFIED T `icv-foundation.test.ts`, `tests/icv/lifecycle.spec.ts` | Status is not readiness → P2 |
| I2 Resolution/assignment · ICVS | W `icvs/capability-resolver.ts`, `research-startup.ts` · role/default/active registration → leased research assignment | VERIFIED U `capability-resolver.spec.ts`, X `research-startup.spec.ts` | No measured competence selection → P2 |
| I3 Execution and review · research ICV/ICVS | W `research-execution.ts`, `routes/research-runtime.ts` · source or demo → recorded result and Governor review | VERIFIED X `research-runtime.spec.ts` | Source quality and reviewer agreement unmeasured → P3 |
| I4 Interruption · ICVS | W `project-orchestration.ts`, `routes/projects.ts` · session/leases → pause, resume, stale-result rejection | VERIFIED X `project-orchestration.spec.ts`; original media outcome UNKNOWN | Owner reconciliation BLOCKED pending executor evidence → P3 |
| I5 Individual lifecycle · ICV | W `icvs/runtime/registry.ts`, `icvs/runtime/execution.ts` · deployed Map entry + handler → task output, confidence, duration | IMPLEMENTED / EXPERIMENTAL S | No demonstrated D1 version binding, certification test or durable skill record → P2 |
| I6 Individual feedback · ICVS | W `icvs/runtime/feedback.ts`, `icvs/runtime/metrics.ts` · result → weighted copy or up to 2,000 process samples | IMPLEMENTED / PARTIAL S | No durable production consumer located → P2, P5 |
| H1 Collective work · ICVS | `icvs/max-layer.ts`, W `project-icv-gateway.ts` · reviewed parents → dependent drafts, rejection stops execution | VERIFIED X `project-icv-gateway.spec.ts`, `project-orchestration.spec.ts` | Shared task context only → P3, P7 |
| H2 Collective discovery · ICVS | W `mesh/transfers.ts`, `manifold/discovery.ts` · local router → transfer; discovery accepts supplied transfer results | EXPERIMENTAL S | No established persistent propagation or conflict review → P7 |

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3a638148d3bdc78e2bd390a8319a6d9630fbe15e3f31ed9485d44836d4205e49 -->

## Perception, memory and reasoning

### P4 update · December 13, 2026

These rows supersede B2–B4 below for local evidence queries. C1 now has an extractive read path; general provider answer quality remains unverified.

| Capability | Implementation | Evidence | Residual risk |
| --- | --- | --- | --- |
| B2 Knowledge retrieval · BE-MAX | B `retrieval/d1-repository.ts`, `evidence/read.ts` · literal archive search and qualified personal/project evidence | VERIFIED locally T `bemax-evidence-evaluation.spec.ts` · [P4 report](MAX-COGNITIVE-005-VERIFICATION.md) | Limited terminology and bounded scope; no production recall or latency evidence |
| B3 Memory provenance · BE-MAX | B `conversation/turn.ts`, `reasoning/evidence-answer.ts` · P1 message and persisted node receipt, or P3 result and owner review | CONNECTED T `bemax-evidence.test.ts`, `max-layer-discovery.spec.ts` | Verifies what was recorded; cannot establish external truth |
| B4 Association and correction · BE-MAX | B `evidence/qualification.ts`, `memory-graph/graph.ts` · scoped corrections, expiry, conflict and abstention | PARTIAL T `bemax-evidence.test.ts` | No general semantic contradiction detector or reversal authority; [P5 gates](MAX-COGNITIVE-006-PREPARATION.md) |

### Original audit


<!-- /coderabbit-ai-generated:v1 -->

| ID · capability / owner | Source · dependency → consumer and observed boundary | State · test or inspection | Limitation → development |
|---|---|---|---|
| A1 Workspace perception · Portal/BE-MAX | P `routes/workspace-context.ts` → P `components/bemax/BemaxHud.tsx` · role, time and consent bound label inclusion | VERIFIED P `api/__tests__/workspace-context.test.ts` for projection | Context may expire; no implicit project details → P4 |
| A2 External evidence · BE-MAX | B `web/search.ts` · opted-in search → bounded snippets/page data in reasoner | CONNECTED; reader VERIFIED T `domain-reader.test.ts` | Origin and sanitation do not rank credibility → P4 |
| A3 Observations · Sports | W `sports-observations.ts` · staff input → D1 source reference with validation and retry isolation | VERIFIED T `sports-observations.test.ts` | Not a general sensor stream → P4 |
| B1 Conversation continuity · BE-MAX | B `conversation/repository.ts` · owner ID → saved messages and resumed bounded history | VERIFIED T `bemax-conversation-isolation.test.ts`, `workers-ai-chat.test.ts` | Session must be reauthorized; no full restart drill → P1 |
| B2 Knowledge retrieval · BE-MAX | B `retrieval/d1-repository.ts` · owner and query → literal matches in search/chat | VERIFIED T `bemax-memory-search.test.ts` | Recall, latency at scale and freshness UNKNOWN; vector path not injected → P4 |
| B3 Memory provenance · BE-MAX | B `runtime/engine.ts:36`, W `routes/bemax-runtime.ts:96`, B `memory-graph/graph.ts` · temporary IDs → API; fresh IDs → D1 | CONNECTED / PARTIAL S | Returned creation IDs cannot be used as durable receipts → P1 |
| B4 Association and correction · BE-MAX | B `memory-consolidation/consolidator.ts`, `memory-graph/graph.ts` · candidate pairs and owner link API; chat omits links | IMPLEMENTED / PARTIAL S | No general supersession, retention or dispute flow found → P1, P4 |
| B5 Institutional memory · MAX-CORE/Governor | [Specification](../beemax-foundational-architecture-v0.1.md) · proposed memory scopes → future consumers unspecified | PLANNED S | Ownership, retention and access decisions outstanding → P4, P7 |
| C1 Reasoning · BE-MAX | B `reasoning/context-reasoner.ts`, W `providers.ts` · bounded history → mock provider; revoked reply discarded | VERIFIED T `workers-ai-chat.test.ts` | Answer quality, independent hypotheses and contradiction detection UNKNOWN → P4 |
| C2 Planning · BE-MAX/ICVS | B `orchestration/planner.ts` text splitter; W `project-plan.ts` validates supplied graph → project routes | Splitter IMPLEMENTED S; graph VERIFIED U `project-plan.spec.ts` | No autonomous conversion into approved assignments → P6 |
| C3 Project awareness · BE-MAX/MAX-MEDIA | W `routes/projects.ts`, `max-layer-discovery.ts` · linked conversation and idea → structured proposal | VERIFIED X `max-layer-discovery.spec.ts` | No universal cross-project synthesis → P4 |

## Evaluation, adaptation and initiative

| ID · capability / owner | Source · dependency → consumer and observed boundary | State · test or inspection | Limitation → development |
|---|---|---|---|
| D1 Pattern governance · ICVS | W `governance/learning-gate.ts` → `manifold/promotion.ts` and `governance/approvals.ts` under W · flags → eligibility and optional audit | CONNECTED / EXPERIMENTAL S | No verified evidence binding or production promotion loop → P5 |
| D2 Offline experience · model service | M `data/build_datasets.py`, `data/rewards.py` · approved chains → shards, reject mismatched causation | VERIFIED Y `test_pipeline.py` | Portal export BLOCKED pending approved producer and data authority → P5 |
| D3 Weight updates · model service | M `train.py`, `model.py` · synthetic text → lower training loss and reload; M `train/common.py` → supervised masks | Prototype OPERATIONAL / VERIFIED M `test_model.py` selected test; contracts VERIFIED Y `test_training_contracts.py` | Full stages EXPERIMENTAL; useful gain UNKNOWN → P5 |
| D4 Regression and serving · model service | M `eval/icv_bench.py`, `serve/server.py` · predictions and baseline → decision; mock backend → checked proposal/outbox | VERIFIED Y `test_pipeline.py`, `test_native_inference.py` | No production candidate comparison or automatic rollback proven → P5 |
| E1 Evidence sufficiency · BE-MAX | B `evidence/attribution.ts` → B `runtime/engine.ts` · evidence mean → response | CONNECTED / PARTIAL S | No calibrated uncertainty, error trend or claim-level verification → P4 |
| E2 Domain evaluation · Sports | `services/sports-accuracy/service.ts`, `services/sports-v2/telemetry.ts` · settlement → score; fixture metrics → drift severity | VERIFIED U `sports/accuracy-service.test.ts`, `sports/v2-telemetry.test.ts` | No measured model correction from warning → P5 |
| E3 Scenario interpretation · MAX-SIM | W `max-sim.ts` → B `tools/max-sim.ts` · stored game → bounded latest evidence | VERIFIED T `max-sim-route.test.ts` | Live producer UNKNOWN; owner confirmation needed → P4 |
| F1 Opportunity recognition · Portal | `portal-os/intelligence.ts` → W `operations.ts:420` · product state → explained recommendation | CONNECTED S | No tracked closure or learnt priority → P6 |
| F2 Proposed objectives · BE-MAX | B `reasoning/orchestrator-policy.ts`, W `routes/bemax-runtime.ts` · conversation → recommendation without project write | VERIFIED T `workers-ai-chat.test.ts` for no write | Unattended investigations beyond current permissions BLOCKED by authority → P6 |
| F3 Intervention · Governor | W `routes/bemax-commands.ts`, `access.ts` · proposal → confirmed operation with audit | VERIFIED T `bemax-commands.test.ts` for bounded commands | No generalized permission; preserve explicit confirmations → P6 |
| G1 Project continuity · ICVS | W `routes/projects.ts`, `project-orchestration.ts` · actor-scoped D1 → reviewed history and authorized resume | VERIFIED X `project-orchestration.spec.ts` | No universal recovery across remote systems → P3 |
| G2 Learning continuity · Governor and unit owners | M `eval/icv_bench.py`, W `icvs/runtime/feedback.ts` · separate evaluations and updates, no joined consumer established | UNKNOWN S | No longitudinal retained improvement, source revocation or collective rollback demonstration → P5, P7 |
