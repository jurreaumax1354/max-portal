<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:16e99b49d12cc36836355f60fa58562bdf66e170480a58dc150ea0d29caec5ff -->

# MAX capability integration matrix

## INTEGRATION-002 · owner and invocation boundaries

- **MAX-MEDIA** owns the idea and project. [Plan parsing](../../../apps/worker/src/project-plan.ts) assigns `max-media` from `max-layer-discovery-v1`; [project routes](../../../apps/worker/src/routes/projects.ts) verify the actor's conversation and registered targets. Governor confirmation creates a queued project and first workflow. Starting, reviewing each step and final approval are separate actions. A recommendation is an assessment, not a published work.
- **MAX-SIM** owns stored scenarios. The staff GET and Governor tool POST can have different permissions: [protectPortal](../../../apps/worker/src/access.ts) gates non-GETs when bootstrap credentials are configured. [Console dispatch](../../../apps/worker/src/routes/bemax-console.ts) also requires staff and allowlists `max-sim.latest`. Operator GET 200 and tool POST 403 were observed with configured local fixtures. The development identity shortcut is not evidence of production permission.
- **BE-MAX** presents the result of the [existing adapter](../../../apps/worker/src/bemax/tools/max-sim.ts). The request's internal operation ID is not returned as a durable execution receipt. See [presentation](MAX-BEMAX-CONTEXT-INTEGRATION.md).

### ICVS evidence ladder

ICVs remain the constituent units. The [resolver](../../../apps/worker/src/icvs/capability-resolver.ts) checks target, role and active registration. Project creation separately joins `capability_registry` and `icv_registry` against plan targets; start and claim recheck eligibility. These are separate call sites.

| State | Required observation for a project step |
| --- | --- |
| Registered | Matching ID, role and capability mapping. No runtime claim. |
| Available | Active target and a configured service for this work; current reachability still requires an observation. |
| Invocable | Authorized actor/session, enabled owner, satisfied dependencies, matching assignment and applicable provider/budget gates. |
| Executing | Active lease and running assignment; a gateway operation can still be awaiting response. |
| Completed | Distinguish saved gateway response, orchestration result awaiting review, approved step and final project state. |
| Failed or Interrupted | Failure code, expired claim or uncertain operation. Follow [reconciliation](MAX-EVIDENCE-AND-PROVENANCE-TRACEABILITY.md) before retry. |
| Output Verified | Identity and schema checks validate structure. Record Governor review separately; neither proves a thesis true. |
| Provenance Recorded | Correlate project, step, workflow, assignment, result and events. Provider/model where returned describe origin, not independent verification. |

<!-- /coderabbit-ai-generated:v1 -->

This extends the [existing ownership and interface map](MAX-INTEROPERABILITY-INTERFACE-MAP.md). **Integrated** means a caller reaches an actual implementation; **partial** means a narrower path works while discovery, runtime or evidence is absent. No entry claims hosted operation.

| Owner / capability | Request → consumer and response | Boundary, evidence and failure | Assessment |
| --- | --- | --- | --- |
| MAX-MEDIA / project read and MAX-LAYER preparation | [Mission Control project API client](../../../apps/pages/src/api/projects.ts) reads `GET /api/projects/{id}` → actor-owned project, steps/events/results; existing MAX-LAYER creation submits a project plan to `POST /api/projects`. | Governor and actor checks; writes have existing idempotency and lifecycle constraints. Missing/mismatched actor → identical 404. Queued project is not published content. | Integrated read/context; external publishing and execution evidence unknown. |
| MAX-SIM / local compare and stored tree | [ScenarioLab](../../../apps/pages/src/components/max-sim/scenario-lab.ts) calls MAX-CORE with assumptions. [MAX-SIM page](../../../apps/pages/src/pages/MaxSim.tsx) and BE-MAX tool use `GET /api/max-sim/games/{id}/latest` → completed run/tree. | Staff boundary and validated game ID; no completed run, valid run/no nodes, and corrupt data are distinct. Model assumptions and stored evidence are separate. | Integrated; local verification only. |
| MAX-SPORTS / game catalog and governed sports commands | [Sports workspace](../../../apps/pages/src/pages/MaxSports.tsx) and [sports route](../../../apps/worker/src/routes/sports.ts) use stored games, teams and observations. [BE-MAX commands](../../../apps/worker/src/routes/bemax-commands.ts) wrap existing sports handlers. | Staff reads and Governor mutation checks remain at the Worker. Preview/receipt for synthetic comparisons is distinct from observed game results. Unsupported intent stays unavailable. | Integrated for stored reads and governed command path. Live data freshness unknown. |
| MAX-GAMES / reviewed factory handoff | [Projects route](../../../apps/worker/src/routes/projects.ts) receives a completed game project ID and handoff brief on `POST /api/projects/{id}/factory-handoff`; returns project/product linkage or rejection. | Governor, actor, completed game project and handoff constraints; product handoff is not a packaged, tested or deployed game. | Integrated handoff; cross-host gameplay and live QA not verified. |
| MAX-CORE / calculation, replay and verification | [Core integration map](../audits/MAX-CORE-INTEGRATION-MAP.md): local simulation/provenance methods and typed IDs; optional gateway routes depend on injected services. | Consumers own permission before accessing evidence. Core replay validity is scoped to its inputs. Missing live adapter yields unavailable rather than evidence. | Integrated core imports and selected adapters; partial live gateway binding. |
| ICVS / capability and executions | [Capability resolver](../../../apps/worker/src/icvs/capability-resolver.ts) maps capability to active registration; [project reads](../../../apps/worker/src/routes/projects.ts) and [research workflow reads](../../../apps/worker/src/routes/research-runtime.ts) supply assignment/result/event state. | Existing service and session fences. Registry state is administrative; only persisted executor results and review confirm the relevant outcome. Missing live `/api/icvs` adapter yields 503. | Integrated local orchestration and read path; live ICV availability not established. |
| Marketplace / catalog and staff review | [Staff operations](../../../apps/pages/src/pages/MarketplaceOperations.tsx) reads `/api/marketplace/operations`. [Customer Worker](../../../apps/worker/src/marketplace-worker.ts) processes storefront reads with its own identity/entitlements. | Staff and customer access remain separate. No context or execution authority is sent to Marketplace. | Integrated in respective surfaces; no shared session or companion. |

See [evidence traces](MAX-EVIDENCE-AND-PROVENANCE-TRACEABILITY.md) for scope and test paths. General per-actor cross-project discovery remains planned.
