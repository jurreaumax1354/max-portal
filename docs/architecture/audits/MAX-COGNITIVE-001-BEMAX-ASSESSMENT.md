<!-- coderabbit-ai-generated:v1 -->

# BE-MAX as integrated intelligence

MAX-COGNITIVE-001 · `d5c5e12` · [Architecture](MAX-COGNITIVE-001-EXISTING-ARCHITECTURE-ASSESSMENT.md) · [Matrix](MAX-COGNITIVE-001-CAPABILITY-MATURITY-MATRIX.md) · [ICVs and ICVS](MAX-COGNITIVE-001-ICV-AND-ICVS-ASSESSMENT.md) · [Learning](MAX-COGNITIVE-001-LEARNING-AND-ADAPTATION-ASSESSMENT.md) · [Roadmap](MAX-COGNITIVE-001-DEVELOPMENT-ROADMAP.md) · [Verification](MAX-COGNITIVE-001-VERIFICATION-REPORT.md)

## One interaction, several scopes

The [companion integration matrix](../ux/MAX-BEMAX-COMPANION-INTEGRATION-MATRIX.md) describes the Portal surfaces. `apps/pages/src/components/bemax/BemaxHud.tsx` uses `apps/pages/src/routes/workspace-context.ts` to project role-filtered navigation and project state. The companion can explain the current workspace. The expanded workspace exposes conversations, operations, projects and evidence. Switching surfaces does not grant the model access to everything displayed.

`portableContext` defaults to private. A consenting, eligible user can include a current workspace **label**. `workspaceMessage` checks freshness again at send time (project lifetime 30 seconds); revocation stops subsequent inclusion. This is text in a message, not permission to retrieve the project. Historical messages can still contain previously shared text. Project links and actor-scoped reads have separate lifetimes.

## From question to answer

W = `apps/worker/src/`; B = W `bemax/`.

1. W `index.ts:107` applies the Portal boundary. W `routes/bemax-console.ts` dispatches chat to `routes/bemax-runtime.ts`. `handleBemaxChat` checks staff, write eligibility, message length (20,000), conversation ID (200), optional boolean search, provider configuration and conversation ownership. Explicit web search uses a bound service or enabled Exa path. Failure to configure reasoning returns 503. A displayed provider status is not a successful inference.
2. B `conversation/repository.ts` and `retrieval/d1-repository.ts` reload history and owner memory. Search takes the first 200 trimmed query characters, uses case-folded substring matches in label or content and takes newest first (chat limit 100, console search 12). B `retrieval/service.ts` accepts vector search, but this route supplies only D1. A paraphrase may miss a relevant statement. Owner scope alone does not establish relevance to the selected project.
3. B `reasoning/context-reasoner.ts` assembles up to 20 items and six recent user/assistant messages of up to 1,000 characters each. It distinguishes untrusted snippets, earlier messages and supplied evidence in the prompt. `PortalRoutedLLMProvider.chat` calls W `providers.ts` with actor/conversation lineage. B `evidence/attribution.ts` selects evidence nodes, and `runtime/engine.ts` averages their confidence (zero without evidence). `memoriesUsed` indicates supplied evidence, not proof that every claim follows from it. The flow does not independently check citations, competing hypotheses or contradictions.
4. W `routes/bemax-runtime.ts:87` appends the user before inference. A failure can leave an unanswered turn. B `memory-consolidation/extractor.ts` accepts user statements of at least 20 characters, classifies cues as risk/opportunity/evidence and defaults to evidence. Scoring and per-pass deduplication in `consolidator.ts` do not establish factual reliability. D1 nodes retain source message IDs. The assistant message records confidence, memory references and available web sources.

### Finding B3: a returned ID cannot reliably trace a saved node

B `runtime/engine.ts` creates temporary messages and candidates and returns their IDs as `memoriesCreated`. W `routes/bemax-runtime.ts:91` separately reads the last two messages **before** saving this response, runs extraction again and discards the values returned by B `memory-graph/graph.ts:addNode`, which allocates fresh IDs. Candidate links are intentionally omitted. On concurrent turns, selecting the latest pair also risks attributing the wrong input. The ID mismatch follows from the source; concurrency impact is a hypothesis to test. No production incident count is inferred. Package P1 must check callers and clarify the public field before correction.

## Reasoning, initiative and control

B `orchestration/planner.ts` splits text into up to eight steps by default. B `orchestration/bemax-reasoner.ts` can answer from a supplied graph snapshot. Neither supplies the chat route with an autonomous planning loop. `portal-os/intelligence.ts` gives rule-based attention/readiness/score recommendations through W `operations.ts:420`. MAX-LAYER can formulate a question for approved investigation. Project results, operational recommendations, sports records and MAX-SIM are individually accessible; no automatic multi-project synthesis or persistent self-directed objective queue was established.

| Action | Existing authority and evidence |
|---|---|
| Context, conversation, stored evidence | W `access.ts:197` applies Governor checks to non-GET operations on the protected path and to decisions; route-specific checks also apply. With configured credentials staff can read MAX-SIM via GET while an Operator can be denied the tool POST. Local bypass is not a production entitlement. |
| Governor commands | W `routes/bemax-commands.ts:51` requires Governor even for command reads. Writes: sports simulate/predict, project create, workflow create/queue/cancel/requeue, ICV activate/suspend/archive, approval approve/reject/override. Require the same actor's five-minute proposal, explicit confirmation, input integrity, current snapshot, claim and audit. Existing downstream checks still apply. |
| Supervised work | W `routes/projects.ts` separates creation, start, step review/retry, cancellation, final review and factory handoff. W `routes/research-runtime.ts` gates assignment and review. Execution of permitted steps follows the accepted graph. Neither model prose nor `review-icv` authorizes release. |

These are working intervention points. Revocation fences later writes; it cannot establish whether an external operation already ran. No general right to initiate reversible changes, alter a model, expand access or deploy follows from these paths.
