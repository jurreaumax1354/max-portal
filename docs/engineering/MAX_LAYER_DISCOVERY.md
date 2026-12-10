<!-- coderabbit-ai-generated:v1 -->

# MAX-LAYER Discovery

Open **Mission Control → Projects** in Portal-OS1 as Governor. Choose **MAX-MEDIA** as the domain and **MAX-LAYER Discovery** as the project type. Enter a working title and a raw idea, then choose a preferred format or let discovery recommend one. In BEEMAX, type `Create MAX-LAYER discovery: <raw idea>`, confirm the project, and open it in Mission Control. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:269e48c3af0f3627d38b83a659f10aa2ea5fcb723edf30b6c60493ac2db2b39c -->

The BEEMAX confirmation also lets you choose a preferred format.

<!-- /coderabbit-ai-generated:v1 --> Queueing a project does not run it.

1. **Stage 1: Discovery.** Start the project explicitly. The analysis ICV uses the versioned MAX-LAYER instructions to produce the observation, architecture, thesis, research question and a handoff package with title options, potential scores, preferred direction and a recommendation. This is a draft and may contain hypotheses that need evidence. No research source is called in this step.
2. **Handoff.** Open the discovery result in Mission Control. Review the assumptions and central question. Approval sends that question to the configured research source; remove private material from the original idea and reject any draft with an inappropriate question. A rejected discovery stops the project. To revise an immutable result, queue a fresh project. If a research source is unavailable, approval is blocked and the discovery result stays in review.
3. **Stage 2: Development.** Research, structure, narrative planning and review ICVs run in dependency order with Governor review between steps. Later steps receive the reviewed discovery package and applicable reviewed results. The outcome is a development package for human production. Factory publication and Marketplace listing are separate release operations.

## Operations

Apply D1 migration `0048_max_layer_discovery.sql` before deploying the Portal and private project executor on the same database. The migration adds a table for MAX-LAYER input and the format preference. Its rollback refuses to discard existing ideas. Explicit custom projects retain the same request and review contracts.

The existing [project orchestration](PROJECT_ORCHESTRATION.md) and [executor](PROJECT_ICV_EXECUTOR.md) gates apply. Production requires a live Governor session, enabled orchestration, registered active ICVs, a configured project executor and approved inference provider. Stage 2 additionally needs a trusted research source. The discovery call uses a 2,048-token Workers AI output allowance reserved under the existing budget controls; other requests retain their current allowance. Restore and verify scheduled recovery before a production rollout.

A local run with synthetic providers validates routing, structured results and the review gate. It does not validate provider quality or production settings.