<!-- coderabbit-ai-generated:v1 -->

# Individual cognitive units and ICVS

MAX-COGNITIVE-001 · `d5c5e12` · [Architecture](MAX-COGNITIVE-001-EXISTING-ARCHITECTURE-ASSESSMENT.md) · [Matrix](MAX-COGNITIVE-001-CAPABILITY-MATURITY-MATRIX.md) · [BE-MAX](MAX-COGNITIVE-001-BEMAX-ASSESSMENT.md) · [Learning](MAX-COGNITIVE-001-LEARNING-AND-ADAPTATION-ASSESSMENT.md) · [Roadmap](MAX-COGNITIVE-001-DEVELOPMENT-ROADMAP.md) · [Verification](MAX-COGNITIVE-001-VERIFICATION-REPORT.md)

## Identity before assignment

The [original capability audit](ICVS-ICV-CAPABILITY-AUDIT.md) describes several lifecycles. The following distinctions matter for development. Paths prefixed W are under `apps/worker/src/`.

| Identity plane | Structure and consumer | What persists |
|---|---|---|
| Declared and administrative | `registries/icvs/research-icv.json`, W `routes/icv-registry.ts`, `services/icv-registry/transitions.ts`: id, role, domain and status; active can become suspended or archived | D1 registration, changes and assignment history. An archived record is not a candidate for reactivation. JSON alone confers no authority. |
| Individual development library | W `icvs/runtime/types.ts`, `registry.ts`, `lifecycle.ts`, `execution.ts`: objectives, version, capabilities, memory references, confidence, effectiveness. Registered → training → validated → certified → deployed; suspension and return paths exist | Map and bound handlers in process. Transition labels enforce order, not actual training or certification criteria. The role vocabulary differs from the four project capabilities. |
| Core execution | `max-core/icv/ICV.ts`: id/name and initialize(context), execute, shutdown. Kernel context supplies typed objects, events and messages | Host lifetime unless explicitly persisted. A sports object is not a D1 administrative registration. |

Do not collapse these states. A durable administrative ID does not identify the precise implementation that generated an output. Use the existing assignment, version and source identifiers to establish that relationship before attributing experience.

## Responsibilities demonstrated in source

These are observed responsibilities, not a complete inventory of the human-derived design. The four targets come from W `icvs/capability-resolver.ts` and `project-plan.ts`. The latter declares its own mapping. The executor in W `project-icv-gateway.ts` handles three of them with a shared implementation. Distinct responsibilities do not demonstrate four separately trained models.

| Unit | Inputs → cognitive contribution → handoff | Verification boundary |
|---|---|---|
| `analysis-icv` | MAX-MEDIA idea and preferred format → structured discovery including question; later, approved discovery and research → structure | `max-layer-discovery.ts` in W parses discovery. Structural acceptance and Governor judgment are separate. |
| `research-icv` | Step name or approved discovery question → bound source search and summary → findings with source data | W `research-source.ts`, `research-execution.ts`. Demonstration output must stay distinguishable from research. Source presence cannot establish truth. |
| `writer-icv` | Reviewed discovery, research and structure → narrative plan draft | Reviewed inputs must match D1 dependencies. Draft remains subject to review. |
| `review-icv` | Prior approved materials including narrative → review draft | Same gateway family. Independence of judgment is unproven; final approval belongs to the Governor. |
| Sports ICV | W `icvs/sports/SportsICV.ts` wraps `max-core/icv/sports/ICVSports.ts`; match → scheduled game state, events, replay evidence | W `icvs/sports/SportsService.ts` checks replay before returning. No evidence this instance is a selectable project target. |

## Two coordination traces

1. **Supervised research.** W `routes/research-runtime.ts` checks Governor, mutation keys and runtime conditions. `resolveCapability` checks the declared target, D1 default, role and active status. Recheck at assignment because eligibility can change. Explicit resolution, assignment and acceptance coexist with W `research-startup.ts` jobs. The latter fences writes by job lease and live session. W `research-execution.ts` manages execution ownership; a stored result awaiting review can be completed with a reason recorded in `research_reviews`. See `apps/worker/d1/migrations/0052_research_assignment_revocation_reconciliation.sql` for interrupted authority. A completed workflow does not update a research skill score.
2. **Supervised projects.** W `routes/projects.ts` validates actor and plan, then separately starts work. `icvs/max-layer.ts` defines discovery → research → structure → narrative → review with explicit multi-parent dependencies. W `project-orchestration.ts:34` branches to research or `PROJECT_ICV_EXECUTOR`. W `project-icv-gateway.ts:33` checks running project, assignment, registration, lease and parent payloads. The service returns correlated drafts. Review permits dependent work; final review is separate. Cancellation or reasoned retry is a Governor operation. A lost response may follow executor work. Reconcile step, workflow, assignment, correlation and result against the service owner before any retry; see the [unresolved media record](../ux/MAX-EVIDENCE-AND-PROVENANCE-TRACEABILITY.md).

## Development and exchange

W `icvs/runtime/execution.ts` binds registered handlers, requires deployment, checks confidence and returns success, duration and output or a failure with zero confidence. W `mesh/transfers.ts` selects a deployed capable unit by effectiveness then ID, refuses a selected self-target and reports latency and utility. This differs from the fixed D1 resolver. No production feedback writeback or mesh assignment path was located. `tests/icv/lifecycle.spec.ts` tests administrative and assignment transitions only; it does not exercise learning. Keep each unit's experience attributable, including negative outcomes and disputes, before testing any shared effect (matrix I1–I6, H1–H2).
