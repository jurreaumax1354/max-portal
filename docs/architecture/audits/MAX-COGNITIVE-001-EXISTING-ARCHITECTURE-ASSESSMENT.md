<!-- coderabbit-ai-generated:v1 -->

# Existing MAX cognitive architecture

MAX-COGNITIVE-001 · `d5c5e12` · [Matrix](MAX-COGNITIVE-001-CAPABILITY-MATURITY-MATRIX.md) · [ICVs and ICVS](MAX-COGNITIVE-001-ICV-AND-ICVS-ASSESSMENT.md) · [BE-MAX](MAX-COGNITIVE-001-BEMAX-ASSESSMENT.md) · [Learning](MAX-COGNITIVE-001-LEARNING-AND-ADAPTATION-ASSESSMENT.md) · [Roadmap](MAX-COGNITIVE-001-DEVELOPMENT-ROADMAP.md) · [Verification](MAX-COGNITIVE-001-VERIFICATION-REPORT.md)

**MAX can preserve conversations, retrieve earlier statements, coordinate reviewed work and replay selected domain events. The evidence stops short of sustained cognitive development.** A later task can receive different context, but no inspected end-to-end path shows that a reviewed correction improves a particular unit on new cases, survives restart and can be reversed. Counting files or averaging maturity labels would hide that distinction.

## Start with the original design

The [foundational specification](../beemax-foundational-architecture-v0.1.md) places integrated intelligence under UMBRELLA and relates it to UNIVERSE-MAX, the ICV architecture and simulation. It explicitly leaves universal ontology, five memory scopes and cross-domain reasoning open. The [model requirements](../beemax-foundation-model.md) distinguish owned weights and training lineage from an inference endpoint. `MAX-ARCHITECTURE/` contains ten tracked placeholders. The implementation is distributed. Read the [earlier cognitive audit](MAX-COGNITIVE-ARCHITECTURE-AUDIT.md) and [core map](MAX-CORE-INTEGRATION-MAP.md) as historical baselines. This assessment follows current callers, including the newer workspace consent and evidence paths.

ICVs are constituent cognitive units with individual responsibilities and development histories to preserve. ICVS is the organisation, coordination, development and verification function distributed across registrations, workflows, services and review. BE-MAX integrates intelligence for the Governor. MAX-CORE supplies reusable primitives. These are responsibilities, not four nested services.

## What actually communicates

| Boundary | Producer → consumer | State and authority |
|---|---|---|
| Human direction | Portal companion or expanded workspace → `apps/worker/src/routes/bemax-runtime.ts` → provider and memory; explicit operations take separate routes | Staff identity scopes history. Governor commands use proposals; reviewed projects have their own lifecycle. A prompt grants neither. |
| Collective work | `apps/worker/src/routes/projects.ts` → `project-orchestration.ts` → source adapter or project gateway → result → Governor → dependent step | D1 holds actor, graph, assignments, leases, results and decisions. Approved inputs can cross a step boundary. Approval does not globally promote knowledge. |
| Research | `apps/worker/src/routes/research-runtime.ts` → startup/execution services → source-bearing output → reasoned review | Workflow state and session checks control progress. Results are not automatically BE-MAX memories. |
| Domain experience | `apps/worker/src/gateway.ts` → `icvs/sports/SportsService.ts` within Worker → core kernel → replay | Request lifetime. Separate D1 observations, settlement and telemetry have different identifiers and lifetimes. |
| Stored scenarios | `apps/worker/src/bemax/tools/max-sim.ts` → `max-sim.ts` in Worker root → latest matching stored tree | A read. Neither the browser scenario calculation nor a successful lookup establishes a hosted simulation. |

## Shared foundations and boundaries

Paths below start at repository root; W means `apps/worker/src/`. The matrix gives test scope and development references.

- **Identity and objects.** `max-core/identity/IdentityEngine.ts`, `objects/UniverseObject.ts` and `registry/ObjectRegistry.ts` under MAX-CORE support identified state. W `icvs/sports/SportsState.ts` uses the object abstraction. A kernel object ID, staff owner, D1 registration and executor version answer different questions. No general mapping to BE-MAX memory provenance was established.
- **Runtime and exchange.** `max-core/icv/ICV.ts` receives `runtime/KernelContext.ts`; `max-core/test/coordination.test.ts` proves local event broadcast and addressed messages. W `runtime.ts` imports the adapter registry and simulation engine; `icvs/engines.ts` uses core simulation for staged work. W `providers.ts` consumes the `events/BemaxInference.ts` guard. These are selective integrations. The chat handler does not boot a persistent kernel for each person.
- **Persistence and replay.** [Core storage](../../../max-core/docs/Storage.md) depends on a host. `max-core/runtime/recovery/RuntimeSnapshot.ts` and `provenance/ProvenanceRecorder.ts` support recovery and history within their contracts. W sports returns `REQUEST_ONLY` and shuts down. W `proof-worlds.ts` imports `max-core/world/proof.ts`; world state is a separate application of core semantics. No universal institutional memory follows from these examples.
- **Interoperability.** `registries/icvs/index.json` describes declarations; `services/icv-registry/transitions.ts` governs administrative transitions. `contracts/workflows.api.json`, `contracts/routing.api.json`, `adapters/registry.ts`, `runtime/workflow-engine/workflow-engine.ts` and `services/workflow-history/repository.ts` describe or support Portal operations. They do not attest executor health. `icvs/index.ts` is a frame bridge with a simulated hash; `icvs_protocol.md` illustrates a message. Neither proves authenticated cross-host delivery.

## Operating conclusion

D1 records can be reloaded under fresh authority. Prompts, kernel subscriptions, local maps and browser selections require reconstruction. A durable result may still be unreviewed, a reviewed result may still be wrong, and a revoked session cannot be treated as continuing permission. The first useful step is making one exchange traceable through storage and retrieval. Then measure what changes in the next decision. The roadmap preserves the current owners throughout.
