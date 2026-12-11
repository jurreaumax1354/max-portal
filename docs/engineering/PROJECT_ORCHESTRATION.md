<!-- coderabbit-ai-generated:v1 -->

# Multi-ICV project orchestration

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:cd5532861e46959d745d820c39dc92e4f68d96106de7f8e0b7593b6504c465dc -->

The project API accepts an explicit dependency graph of up to eight steps using the registered research, analysis, writing and review capabilities. It rejects cycles and unknown dependencies. Standard projects create a queued workflow for each step. New MAX-LAYER projects create only the discovery workflow initially; each approved step creates the next workflow in the same transaction as its review. Existing projects retain their original workflows. The project detail API returns created steps only, so callers must not assume all five MAX-LAYER steps exist from creation. A claimed step receives an ICV assignment. The existing single-research-workflow tables and their one-result contract are unchanged; project step results and reviews are held in the project tables.

<!-- /coderabbit-ai-generated:v1 -->

A Governor may create a plan and start it. Each result enters review. A Governor must record a review note before a dependent step can run. After every step is reviewed, the project enters review and requires a final Governor review. Completion records execution and review; it does not by itself authorize publication or other production use. The existing Institute research, AI and publication policies remain in force.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a9f8f1a6c6ccfb22ae4ff02e5e24f3f0de69f1e4f01d627e9523b11714c172c0 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b96dcd8aebbc4a986c1dcf1e0b429515a53159e12512c287dd453242ce43f647 -->

Mission Control creates a four-step research, analysis, writing and review plan for the selected domain. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:45571919b14914fee533610cceb629d7cb6f87f212b0110a8c9cbf8fa89d3bdd -->

For MAX-GAMES it also offers an eight-step planning project: intake, market evidence assessment, requirements, experience design, architecture, implementation plan, quality and compliance plan, and review. Market assessment must identify missing evidence; it is not proof of market validation.

<!-- /coderabbit-ai-generated:v1 --> These are drafts from the existing analysis, writing and review ICVs, not game-building or compliance executors; each output needs Governor review. BEEMAX can queue the four-step plan after confirmation for an explicit command such as `Create MAX-GAMES project: Project Atlas`; execution starts separately in Mission Control. The API also accepts other explicit acyclic graphs. The system does not automatically decompose arbitrary goals or build a complete product.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e6b097d77a88a50f398275230a4a92b7488f65c0fd8130e31d2926f0ac1bc25d -->

## MAX-GAMES factory handoff

A Governor may send an owned, completed and approved MAX-GAMES project to Product Factory by submitting a product name and brief in Mission Control. One atomic D1 transaction creates the Idea, its project link, activity and a project event; retries with the same key replay the link. A different handoff cannot replace it. The existing factory actor starts the intake, with scheduled reconciliation if activation is interrupted.

The project review remains a review of project outputs. The submitted brief is the product's scope; the handoff does not prove that the generated work satisfies it, create a game, or grant publication approval. Factory Build, QA and Package still need a trusted executor and real evidence. Publishing still needs the existing release approval and configured publisher. Migration 0040 adds the link and refuses rollback while handoffs remain.

## Required services

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:60f2654b3fa86e0fd6686172e75bc39667c1055e1c56231dff7bdb624f0c6346 -->

The research step uses the provider-neutral `RESEARCH_SOURCE` binding documented in [Research source service](RESEARCH_SOURCE_SERVICE.md). A curated source implementation is available but no real source service is configured here. Other steps use the [project ICV executor](PROJECT_ICV_EXECUTOR.md) through `PROJECT_ICV_EXECUTOR`; its binding and enable flag are also absent by default. Registry declarations are not evidence that executors are running. The start request checks that each ICV is active and its required service is configured. Production start and review also require a live Governor JWT session and `PROJECT_ORCHESTRATION_ENABLED=true`; the flag is not enabled by this change.

<!-- /coderabbit-ai-generated:v1 -->

The executor receives `POST https://project-icv.internal/execute` with `Idempotency-Key` equal to the stable step ID. Its JSON request includes projectId, stepId, workflowId, assignmentId, icvId, capability, task and reviewedInputs. The response must return the same projectId, stepId, assignmentId and icvId, a nonempty summary, and an object payload. Responses are limited to 64 KiB. A trusted executor must durably deduplicate the operation key and must not perform unrelated or unapproved side effects: this runtime can fence result commits but cannot make a remote service idempotent. The service must enforce its own input, model, data and tool policies. Never connect an arbitrary user-supplied URL.

## Recovery and limits

Claims have a two-minute lease; a stale owner cannot store a result. Scheduled recovery reclaims expired steps and retries transient failures at least five and fifteen seconds later, up to three attempts; the cron interval may delay retries. When authorization expires, execution pauses and the requesting Governor must resume it with a new session. Dependent steps consume only reviewed parent results. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:abc4d62ea613348cef28259ffa7e04e4d2a93c00165abb1f60fe788c09ccb048 -->

Events, workflow history and reviews are retained in D1. Governors can cancel a queued or running project with a reason; a late result cannot be committed after cancellation. The executor must still handle any request it has already received. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5cbf15ad7678e5a223bf74ff834738042b769037dc520ff0fb6bf106c89f2042 -->

The requesting Governor can retry a failed step that has no stored result, after restoring its ICV and service. Retry retains history and reuses the executor operation key. Rejected results are immutable and cannot be retried in place; create a new project for a new attempt.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

Migration 0034 adds the project tables. Its rollback refuses to delete persisted projects, events or results. Back up and migrate records before a rollback. The migration, providers, AI controls, distributed recovery, deployment and production behavior need environment-specific validation before enabling this feature. No external executor, live source, production deployment, or provider idempotency has been verified by the local synthetic tests.
