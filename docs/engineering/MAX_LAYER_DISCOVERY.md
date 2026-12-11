<!-- coderabbit-ai-generated:v1 -->

# MAX-LAYER Discovery

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:130a325b7338fd67dded15854963f040c8f77e28fb9c782cd3394bfb5dfae33b -->

In BEEMAX, type `Create MAX-MEDIA discovery: <raw idea>` or `Create MAX-LAYER discovery: <raw idea>`. A Governor can choose a preferred format, or let discovery recommend one, and confirm the project. The project stays linked to that BEEMAX conversation after a reload. The **MAX-MEDIA projects** panel shows progress, results and Governor actions. Mission Control → Projects also supports standalone MAX-LAYER projects.

1. **Stage 1: Discovery.** Select **Start discovery** in BEEMAX. The analysis ICV uses the versioned MAX-LAYER instructions to produce the observation, architecture, thesis, research question, title options, potential scores, preferred direction and recommendation. The result is a draft. This step does not call a research source.
2. **Handoff.** In the conversation, read the discovery result and enter a review note. Approval sends only the central question to the configured research source. Reject a draft with a question that needs revision or includes material that should not be sent. A rejected result is immutable; queue a fresh project for a new attempt. If a research source is unavailable, approval is blocked and the discovery result stays in review.
3. **Stage 2: Development.** Research, structure, narrative planning and review run in dependency order with Governor approval between steps. Later steps receive reviewed inputs. Final approval completes the development package. Factory publication and Marketplace listing follow their own release procedures.

Deploy migration `0049_bemax_conversation_projects.sql` to the same Portal database to enable durable conversation links. Only the requesting Governor can attach a project to a conversation they own. Queueing a project does not start it.


<!-- /coderabbit-ai-generated:v1 -->
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d8d2985fc951f9fe633b8d2c346b2b14b35bfb29acc824295fb056a9c8ed8d5a -->

## BEEMAX candidate guidance

BEEMAX Orchestrator v1 helps assess an idea and can propose the current stage, next action, subsystem, output and decision point in an ordinary conversation. These recommendations do not create or authorize anything. To turn a proposal into a tracked project, use the explicit discovery command, confirm it, then use the project controls in the conversation. Project status comes from Portal, and Marketplace listing and Publishing approval remain separate.

## Operations

<!-- /coderabbit-ai-generated:v1 -->

Apply D1 migration `0048_max_layer_discovery.sql` before deploying the Portal and private project executor on the same database. The migration adds a table for MAX-LAYER input and the format preference. Its rollback refuses to discard existing ideas. Explicit custom projects retain the same request and review contracts.

The existing [project orchestration](PROJECT_ORCHESTRATION.md) and [executor](PROJECT_ICV_EXECUTOR.md) gates apply. Production requires a live Governor session, enabled orchestration, registered active ICVs, a configured project executor and approved inference provider. Stage 2 additionally needs a trusted research source. The discovery call uses a 2,048-token Workers AI output allowance reserved under the existing budget controls; other requests retain their current allowance. Restore and verify scheduled recovery before a production rollout.

A local run with synthetic providers validates routing, structured results and the review gate. It does not validate provider quality or production settings.