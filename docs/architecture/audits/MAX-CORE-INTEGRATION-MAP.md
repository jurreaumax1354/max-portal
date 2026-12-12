<!-- coderabbit-ai-generated:v1 -->

# MAX CORE INTEGRATION MAP

**WP001 · baseline** `ec1a3eb082491ab10aa0e61cf006e029100747a0`

## Scope

MAX-CORE package, hosts, top-level runtime and adapter boundaries.

|Foundation|Producer → consumer|Persistence and authority|
|---|---|---|
|Identity / objects|IdentityEngine and UniverseObject → services/api-gateway/src/services/kernel.ts; SportsICV registers games.|Object IDs identify entities; Worker sessions authorise people.|
|Events / verification|max-core/events/EventBus.ts awaits subscribers; apps/worker/src/icvs/sports/SportsService.ts subscribes, records dependencies and replays a registered game before returning.|Kernel and ProvenanceRecorder are in memory. Service returns REQUEST_ONLY. Replay checks dependency order and reconstructed state, not cryptographic authenticity.|
|Simulation|max-core/simulation/engine.ts → apps/worker/src/runtime.ts → index.ts /sim/tick and /sim/provenance. Portal scenario-lab and proof-world also import core primitives.|Request-scoped adapters, module-level health simulation. Isolate memory is not durable history. Distinguish recorded D1 MAX-SIM scenario trees (max-sim.ts).|
|Storage|max-core/storage/cloudflare.ts supplies D1SyncStore; indexeddb.ts supplies browser storage; max-core-storage.test.ts exercises D1.|Research and Marketplace execute SQL directly. No universal core persistence abstraction.|
|Gateway|services/api-gateway/src/routes/index.ts registers route families. apps/worker/src/gateway.ts injects sports, knowledge, domains, runtime and architect services backed by existing handlers.|Registering optional kernel/events/simulation routes does not instantiate those services in the production adapter.|
|Workflow engine|runtime/workflow-engine/workflow-engine.ts → apps/worker/src/routes/workflows.ts; services/workflow-history maps history and permissions.|D1 transitions and history are separate from in-memory EventBus.|
|Contracts|adapters/registry.ts re-exports the core registry. contracts/{routing.api.json,workflows.api.json,error-catalog.json} and openapi/ describe boundaries; portal-os/ supplies topology, uncertainty and strategic review to the Worker.|A contract cannot establish availability or grant a permission.|

## Direct host references

Includes type imports, excludes test files. The execution examples above establish actual use for specific slices.

| Consumer | Core source dependency |
|---|---|
| apps/pages/src/components/max-sim/scenario-lab.ts | `max-core/simulation/engine.ts` |
| apps/pages/src/components/proof-world/ProofWorldPanel.tsx | `max-core/world/proof.ts` |
| apps/pages/src/components/proof-world/WorldScene.tsx | `max-core/world/proof.ts` |
| apps/pages/src/components/sports-form/SportsFormLab.tsx | `max-core/analytics/sports-form.ts` |
| apps/worker/src/icvs/sports/SportsGame.ts | `max-core/icv/sports/SportsGame.ts` |
| apps/worker/src/icvs/sports/SportsICV.ts | `max-core/icv/sports/ICVSports.ts`, `max-core/runtime/index.ts` |
| apps/worker/src/icvs/sports/SportsService.ts | `max-core/icv/sports/SportsEvents.ts`, `max-core/icv/sports/SportsGame.ts`, `max-core/provenance/index.ts`, `max-core/runtime/index.ts` |
| apps/worker/src/icvs/sports/SportsState.ts | `max-core/identity/Identity.ts`, `max-core/objects/UniverseObject.ts` |
| apps/worker/src/proof-worlds.ts | `max-core/world/proof.ts` |
| apps/worker/src/providers.ts | `max-core/events/BemaxInference.ts` |
| apps/worker/src/runtime.ts | `max-core/adapters/registry.ts`, `max-core/simulation/engine.ts` |
| services/api-gateway/src/routes/events.ts | `max-core/events/EventBus.ts` |
| services/api-gateway/src/routes/messages.ts | `max-core/messages/MessageRouter.ts` |
| services/api-gateway/src/services/kernel.ts | `max-core/events/EventBus.ts`, `max-core/identity/Identity.ts`, `max-core/messages/MessageRouter.ts`, `max-core/objects/UniverseObject.ts`, `max-core/runtime/index.ts` |
| services/api-gateway/src/services/provenance.ts | `max-core/provenance/ProvenanceRecorder.ts` |
| services/api-gateway/src/services/simulations.ts | `max-core/simulation/engine.ts` |

IMPLEMENTED across core; INTEGRATED in sports replay, simulation and gateway adapters; VERIFIED locally by core and Worker storage/sports suites. General durable event lineage across an ICV, product and model release is unverified. First trace one synthetic game ID through state, replay and durable observation, with a restart between write and read.
