<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-004 · discovery before implementation

Remote main and assigned branch: 6f02616e8232706e605ed0570e0e2588cca42350, including #34 (7ebe74b, f33a809). Paths below are relative to apps/worker.

| Existing evidence | Gap / decision |
| --- | --- |
| d1/migrations/0034, 0048, 0050; src/routes/projects.ts: Governor owner, immutable result per step, reasoned step and final review, sequential MAX-LAYER creation in one batch. Step claim advances assigned → accepted → running, result completes assignment but leaves workflow in review. | Review guard trusts status. Require the actual correlated result, assignment and workflow, live reviewing authority, and approved evidence for every parent before consumption. Preserve rejection and existing terminal retry restrictions. |
| src/project-orchestration.ts and project-icv-gateway.ts: dependency status check plus inner join can silently omit a missing result. 0034 records step starts and result IDs separately. | Link the precise parent result and review to each consuming attempt in the existing owner journal. Detect inconsistent completed parents; do not infer review from execution success. |
| 0035 and gateway: unique step, request hash, immutable completed/uncertain operations. Runner retries 503, timeout and expired claims; pause and sibling failure release leases; manual retry resets attempts. | A retry key or reclaimed lease proves no external outcome. Use durable history across resets. Recover a matching completed response only; escalate absent, running, uncertain or conflicting evidence. This intentionally tightens the transient, reclaimed and resumed executor cases in tests/integration/project-orchestration.spec.ts. |
| src/research-execution.ts, research-authority.ts, 0052: bounded read retries, digest and session fences, revoked execution view and narrow assigned → failed transition. src/factory.ts journals independent compensation jobs. | Preserve research recovery and evidence requirements; no inferred revocation from a project pause, no factory compensation authority for an ICV. |
| src/icvs/continuity.ts and evaluation.ts reconstruct one observation per assignment within owner and DB partition; P1 chat provenance has no assignment key. MAX-CORE replay does not prove external effects. | Keep identities, history and evaluations independent. Do not transfer a session, fabricate chat linkage or promote a unit. |

[INTEGRATION-002](../ux/MAX-EVIDENCE-AND-PROVENANCE-TRACEABILITY.md) found no MAX-LAYER rows, results, operations or retries in its local snapshot. Original identifiers and executor logs were absent. Outcome remains unresolved; no recreation or retry. [Roadmap I4](MAX-COGNITIVE-001-DEVELOPMENT-ROADMAP.md) reserves operational recovery for owners.

Historical evidence: P1 publication handoff and P2 task 59645e13 (messages 138/148) report local checks, P1 CI failures and missing independent review. P2 local 548 includes overlapping targeted coverage (97); merge does not establish CI or independent approval. No authoritative hosted check or review details in the supplied checkout. Keep both historical gates open pending provider records.
