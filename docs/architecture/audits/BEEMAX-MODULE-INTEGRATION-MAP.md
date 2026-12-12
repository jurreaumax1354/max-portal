<!-- coderabbit-ai-generated:v1 -->

# BEEMAX MODULE INTEGRATION MAP

**WP001 · baseline** `ec1a3eb082491ab10aa0e61cf006e029100747a0`

## Scope

Module-by-module source dependencies under apps/worker/src/bemax/; follow the incoming reference to identify its consumer.

## The route that answers a console message

`index.ts → routes/bemax-console.ts → routes/bemax-runtime.ts:handleBemaxChat` (all under `apps/worker/src/`). Console dispatch precedes compatibility and legacy handlers. The handler checks staff role, conversation owner and provider readiness, obtains six recent turns and scoped D1 matches, optionally searches the web, then constructs `BemaxRuntime(ContextReasoner, MemoryConsolidator)`. ContextReasoner calls ContextAssembler, EvidenceAttribution and provider.chat. PortalRoutedLLMProvider calls the **outer** providers.ts router. It explicitly rejects embedding requests. MemoryRetrievalService is constructed without its optional VectorSearch. Embedding tests therefore cannot establish semantic chat retrieval.

The engine extracts candidates from an in-memory user/assistant pair. The HTTP handler separately reads the latest two persisted messages **before** appending the current assistant response and reconsolidates them. MemoryGraph assigns fresh node IDs; candidate links are intentionally omitted. The two extractions can have different inputs and IDs. A partial write followed by a 503 can leave a user message in history. Treat returned memoriesCreated as candidates until an owner-scoped readback proves otherwise.

ConversationService.send is an alternative: append user → generate over history → append assistant → optional best-effort ConversationAutoConsolidator. It is not the handler above. The tools endpoint directly invokes the allowlisted MaxSimTool; Governor command execution uses its own persisted proposal protocol. Neither grants a planner the ability to execute arbitrary model output.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f7031cd4ae4e4d9acf8a6c7e1fbb07b2561efaf313cd2837a0b1e566f1c65bd1 -->

## Verified chat-to-D1 readback

At the baseline, the exact execution path (relative to apps/worker/src/) is:

1. routes/bemax-console.ts dispatches POST /api/bemax/chat to handleBemaxChat. routes/bemax-runtime.ts:86 appends the owner’s user message; line 87 invokes the runtime.
2. bemax/runtime/engine.ts:27 calls MemoryConsolidator on an in-memory exchange. bemax/memory-consolidation/consolidator.ts delegates to extractor.ts, which considers only user statements and allocates a UUID per candidate. engine.ts:36 returns these IDs in memoriesCreated.
3. routes/bemax-runtime.ts:95 performs another consolidation on recent persisted messages. At line 96 it passes content and sourceMessageIds to MemoryGraph.addNode, without the candidate ID. bemax/memory-graph/graph.ts allocates a new UUID, inserts it in bemax_memory_nodes and returns the canonical node. The handler does not use that returned ID. At line 100 it appends the assistant reply; at line 102 it sends the first runtime result to the client. The assistant reply is not itself a memory extraction source.

**Observed locally:** Using the existing workers-ai-chat.test.ts fixture setup (migrated D1, synthetic staff credential and mocked HTTP inference), create a fresh conversation, then send one unique qualifying user sentence. HTTP status was 200, memoriesCreated contained one ID and there was exactly one node matching the owner and sentence. Its metadata referenced the actual user message in that conversation. Looking up the returned ID under the same owner found zero rows; it differed from the persisted ID. Diagnostic: npx --no-install vitest run apps/worker/test/wp001-readback.test.ts → 1 file, 1 test passed. The diagnostic was temporary and made no tracked code change. This verifies the discrepancy in a single-turn local fixture; it does not establish production data loss.

**Contract and correction:** bemax/runtime/runtime.ts explicitly calls these newly extracted candidate IDs; apps/pages/src/api/bemax.ts exposes the optional field. Do not silently redefine it. If the Governor wants durable readback, retain candidate semantics, consolidate once against durable user-message IDs and collect the canonical IDs returned by addNode. Agree an additive mapping or versioned response with consumers first. Accept only when every advertised durable ID resolves to the right owner, other owners cannot read it, and retry after a partial write does not duplicate the node.

## Source index

<!-- /coderabbit-ai-generated:v1 -->

All listed files are IMPLEMENTED. INTEGRATED specifically applies to the calls above and the separately traced command/project paths. Each row lists direct relative importers (including tests); barrel exports and explicit type-only imports are excluded. A named import may still be used only for typing. No listed importer means no direct consumer detected by this scan, not proof that an export is unreachable. Paths in the first column are relative to the scoped directory.

| Module | Direct importers (repo-relative) |
|---|---|
| briefs/index.ts | — |
| commands/router.ts | — |
| context/assembler.ts | `apps/worker/src/bemax/reasoning/context-reasoner.ts` |
| context/budget.ts | `apps/worker/src/bemax/context/assembler.ts` |
| context/index.ts | — |
| context/ranker.ts | `apps/worker/src/bemax/context/assembler.ts` |
| context/types.ts | — |
| conversation/compat.ts | — |
| conversation/index.ts | — |
| conversation/repository.ts | `apps/worker/src/bemax/conversation/compat.ts`, `apps/worker/src/bemax/conversation/service.ts`, `apps/worker/src/routes/bemax-console.ts`, `apps/worker/src/routes/bemax-runtime.ts`, `apps/worker/src/routes/projects.ts`, `apps/worker/test/bemax-conversation-isolation.test.ts`, `apps/worker/test/workers-ai-chat.test.ts`, `tests/integration/max-layer-discovery.spec.ts` |
| conversation/service.ts | — |
| conversation/types.ts | — |
| embeddings/index.ts | — |
| embeddings/provider.ts | — |
| embeddings/ranking.ts | `apps/worker/src/bemax/embeddings/service.ts` |
| embeddings/repository.ts | — |
| embeddings/service.ts | `apps/worker/test/embedding-service.test.ts` |
| embeddings/types.ts | — |
| embeddings/vector-search.ts | `apps/worker/src/bemax/embeddings/ranking.ts`, `apps/worker/test/vector-search.test.ts` |
| evidence/attribution.ts | `apps/worker/src/bemax/reasoning/context-reasoner.ts` |
| evidence/index.ts | — |
| index.ts | — |
| legacy-api.ts | — |
| memory-consolidation/auto-consolidator.ts | — |
| memory-consolidation/consolidator.ts | `apps/worker/src/bemax/memory-consolidation/auto-consolidator.ts`, `apps/worker/src/routes/bemax-runtime.ts` |
| memory-consolidation/embedding-indexer.ts | — |
| memory-consolidation/extractor.ts | `apps/worker/src/bemax/memory-consolidation/consolidator.ts` |
| memory-consolidation/index.ts | — |
| memory-consolidation/linker.ts | `apps/worker/src/bemax/memory-consolidation/consolidator.ts` |
| memory-consolidation/repository.ts | — |
| memory-consolidation/scoring.ts | `apps/worker/src/bemax/memory-consolidation/consolidator.ts` |
| memory-consolidation/types.ts | — |
| memory-graph/graph.ts | `apps/worker/src/routes/bemax-runtime.ts`, `apps/worker/test/bemax-memory-search.test.ts` |
| memory-graph/index.ts | — |
| memory-graph/retrieval-engine.ts | — |
| memory-graph/retrieval.ts | `apps/worker/test/bemax-memory-search.test.ts` |
| memory-graph/types.ts | — |
| memory/consolidation.ts | — |
| memory/consolidator.ts | — |
| memory/extractor.ts | `apps/worker/src/bemax/memory/consolidator.ts` |
| memory/index.ts | — |
| memory/linker.ts | — |
| memory/scoring.ts | `apps/worker/src/bemax/memory/consolidator.ts` |
| opportunities/index.ts | `apps/worker/src/bemax/legacy-api.ts` |
| orchestration/bemax-reasoner.ts | — |
| orchestration/evidence-reasoner.ts | — |
| orchestration/index.ts | — |
| orchestration/planner.ts | — |
| orchestration/reasoning.ts | — |
| orchestration/tools.ts | — |
| portfolio/index.ts | `apps/worker/src/bemax/legacy-api.ts` |
| providers/anthropic.ts | — |
| providers/index.ts | — |
| providers/local.ts | — |
| providers/max-llm.ts | — |
| providers/openai.ts | `apps/worker/src/bemax/providers/workers-ai.ts` |
| providers/policy.ts | — |
| providers/provider-router.ts | — |
| providers/provider.ts | `apps/worker/src/bemax/providers/anthropic.ts`, `apps/worker/src/bemax/providers/local.ts`, `apps/worker/src/bemax/providers/openai.ts`, `apps/worker/src/bemax/providers/workers-ai-inference.ts`, `apps/worker/src/bemax/providers/workers-ai.ts` |
| providers/registry.ts | — |
| providers/router.ts | — |
| providers/workers-ai-budget.ts | `apps/worker/src/bemax/providers/workers-ai-inference.ts`, `apps/worker/src/embedded-project-icv.ts`, `apps/worker/src/project-icv-gateway.ts`, `apps/worker/src/providers.ts`, `apps/worker/test/workers-ai-budget.test.ts` |
| providers/workers-ai-inference.ts | `apps/worker/src/providers.ts` |
| providers/workers-ai.ts | `apps/worker/src/bemax/providers/workers-ai-inference.ts`, `apps/worker/test/workers-ai-provider.test.ts` |
| reasoning/context-reasoner.ts | `apps/worker/src/routes/bemax-runtime.ts`, `apps/worker/test/workers-ai-chat.test.ts` |
| reasoning/index.ts | — |
| reasoning/orchestrator-policy.ts | `apps/worker/src/bemax/reasoning/context-reasoner.ts` |
| recommendations/index.ts | `apps/worker/src/bemax/legacy-api.ts` |
| retrieval/d1-repository.ts | `apps/worker/src/routes/bemax-console.ts`, `apps/worker/src/routes/bemax-runtime.ts`, `apps/worker/test/bemax-memory-search.test.ts` |
| retrieval/embeddings.ts | `apps/worker/src/bemax/embeddings/repository.ts`, `apps/worker/src/bemax/embeddings/service.ts`, `apps/worker/src/bemax/memory-consolidation/embedding-indexer.ts`, `apps/worker/src/bemax/retrieval/vector-search.ts` |
| retrieval/index.ts | — |
| retrieval/repository.ts | — |
| retrieval/search.ts | — |
| retrieval/semantic-search.ts | — |
| retrieval/service.ts | `apps/worker/src/routes/bemax-console.ts`, `apps/worker/src/routes/bemax-runtime.ts` |
| retrieval/vector-search.ts | — |
| risks/index.ts | `apps/worker/src/bemax/legacy-api.ts` |
| runtime/engine.ts | `apps/worker/src/routes/bemax-runtime.ts` |
| runtime/index.ts | — |
| runtime/runtime.ts | — |
| sports-orchestrator.ts | `apps/worker/src/routes/bemax-commands.ts`, `apps/worker/test/sports-spread-compatibility.test.ts` |
| tools/approval-repository.ts | `apps/worker/src/bemax/tools/approval-service.ts` |
| tools/approval-service.ts | — |
| tools/contracts.ts | — |
| tools/executor.ts | — |
| tools/index.ts | — |
| tools/max-sim-tool.ts | — |
| tools/max-sim.ts | `apps/worker/src/routes/bemax-console.ts` |
| tools/registry.ts | — |
| tools/selector.ts | — |
| tools/tool-selector.ts | — |
| tools/types.ts | — |
| web/domain-reader.ts | `apps/worker/src/bemax-web-gateway.ts`, `apps/worker/src/research-source-gateway.ts`, `apps/worker/test/domain-reader.test.ts` |
| web/search.ts | `apps/worker/src/beemax-model-gateway.ts`, `apps/worker/src/bemax-web-gateway.ts`, `apps/worker/src/bemax/providers/workers-ai.ts`, `apps/worker/src/bemax/web/domain-reader.ts`, `apps/worker/src/exa-web-gateway.ts`, `apps/worker/src/project-icv-gateway.ts`, `apps/worker/src/project-orchestration.ts`, `apps/worker/src/research-source-gateway.ts`, `apps/worker/src/research-source.ts`, `apps/worker/src/routes/bemax-runtime.ts`, `apps/worker/test/beemax-gateways.test.ts`, `apps/worker/test/beemax-owned-model-web.test.ts`, `apps/worker/test/domain-reader.test.ts`, `apps/worker/test/exa-web-gateway.test.ts`, `apps/worker/test/research-source-gateway.test.ts`, `tests/unit/research-source.spec.ts` |

## Risk and next step

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:18d779943535c89d4768e29aa4df65091c5bccbfb8999178ee1b05130a6feb02 -->

The aliases documented by bemax/index.ts preserve two consolidators, vector-search implementations, repositories and tool registries. Retain compatibility. First establish round-trip identity, partial-write behavior and route ownership; introduce vector search only after an evaluated comparison on the same owner-scoped corpus. See the cognitive audit for process-level tests.

## Other reachable and unproven slices

The read-only legacy-api.ts explicitly constructs RiskService, OpportunityService, PortfolioService and RecommendationService for authenticated summary/detail routes. compatibilityApi in the sibling bemax.ts aliases older paths to those handlers; these services inform a dashboard rather than running the chat inference pipeline. In contrast, no direct constructor call for ConversationService, the inner providers/router.ts ProviderRouter, or the persisted ToolExecutor was found in the baseline source search. The inner router ranks registered providers by health and policy; the live chat route uses the outer router. Keep these IMPLEMENTED library paths separate from INTEGRATED HTTP handlers.

Domain coordination is explicit: routes/bemax-commands.ts imports the shared sports command parser, calls bemax/sports-orchestrator.ts for sports operations and uses routeApi for mapped project/workflow commands. Topic parsing is bounded, not an unrestricted call from the language model.

<!-- /coderabbit-ai-generated:v1 -->
