<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6a7cee049843979ea6cc889006c3672fc69d037716cb7a115d97ec4c6fc99ced -->

# MAX-COGNITIVE-003 · P2 discovery before implementation

Baseline: `bb9eb63b328873fb26874766025bdcbd3f978f98`, including P1 `d3c50a3`. The root P1 publication handoff describes an earlier bundle and target. This assessment uses the merged tree. See the [001 assessment](MAX-COGNITIVE-001-ICV-AND-ICVS-ASSESSMENT.md) and [P2 exit criteria](MAX-COGNITIVE-001-DEVELOPMENT-ROADMAP.md). W = apps/worker/src, D = apps/worker/d1/migrations.

| Evidence | Gap and decision |
| --- | --- |
| D 0024–26: registry ID, immutable assignment identity, unique execution/result and research review. W icvs/capability-resolver.ts checks D1 default, role and active state. W project-plan.ts and project-icv-gateway.ts repeat mappings; project-orchestration.ts sends research to the source adapter. | No new identity needed. Check parity, show current eligibility separately from past work. A registered or active row cannot demonstrate live execution, certification or model identity. |
| D 0032, 0034–35, 0052; W research-authority.ts, research-execution.ts and project-orchestration.ts. Leases, authorization, retries, revocation evidence and step reviews already persist. Step attempts can reset on recovery. | Reconstruct by assignment, including retries and interruptions, without claiming a lease. Use recorded revocation evidence, not AUTH_004 alone. Separate stored result, failed execution and rejection. Never infer old producer versions from today's binding. |
| D 0049, W bemax/conversation/turn.ts and docs/bemax/CHAT-TURN-PROVENANCE.md: an owned project may link to a conversation; a P1 message links to its own canonical memories. | No assignment-to-message key. Follow only explicit owned links. Use the supplied D1 partition and authenticated Governor owner; workflows have no tenant column. Do not infer a shared-database tenant from a domain or expose chat content. |
| W icvs/runtime/{registry,execution,feedback,metrics}.ts: process-local handlers, deployment transitions, smoothed feedback and last 2,000 samples across units. max-core/{identity/Identity,objects/UniverseObject,events/EventBus,provenance/ProvenanceRecorder}.ts and max-core/docs/Provenance.md support typed identities, events and replay. | Neither volatile stream replaces D1. Count evictions separately. Core replay verifies a recorded sequence, not external correctness. No identity equivalence established for sports or local handlers. |
| W research-source.ts records source digests, citations and low confidence. Project gateway records a model label. services/beemax-model/eval/icv_bench.py requires exact held-out cases; 001 learning assessment documents separate approvals for training. | Missing owner-scoped, repeatable baseline across assignments. Measure structural evidence, review and reliability separately. No ground truth or calibrated probabilities in operational records. Use fixed synthetic cases; no export, adaptation, scoring for promotion or new external contract. P5 owns learning. |

## Delivered internal read

Call `individualReport(request, env, icvId, from, split, until)` from `apps/worker/src/icvs/continuity.ts` with the original staff request, trusted Worker bindings and three increasing Date values. The function checks Governor identity, fences the read against session loss and reads one D1 batch. A missing registration or lost session at the fence returns null. The selected DB is the partition boundary. A shared database with overlapping staff IDs would need a separate tenant key before use. No public route, migration, job, learning hook or session transfer is required.

- `registration` is administrative. `available` means the current target resolves; it says nothing about provider health or approval. Each assignment has its own phase. An expired lease or paused step does not count as executing. A prior interruption can coexist with later completion. Confirmed research revocation uses the 0052 view. Project pause does not prove revocation.
- Trace a row back with workflow, correlation, assignment, execution or project step, result and review identifiers/times. A project operation's requested model and template are recorded labels; actual loaded weights and handler revision are unknown. A result-scoped source ID and extracted-text digest can be followed through the stored result. No raw inputs, drafts, sessions, leases or personal memories are returned.
- Windows are `[from, split)` and `[split, until)` by assignment time, read at current state. A late review can change a repeat query. Results above 50 rows report truncation and suppress comparisons; choose narrower windows. The independent process metric `ICVMetrics.window()` counts global evictions since process start only. Historical losses before a restart are unknown.
- Task grouping hashes module, capability, template, step key, task name and origin. This compares repeated task labels, not identical inputs, difficulty or model versions. Manual, demonstration, source and project work have distinct origins. A negative rate delta is a descriptive flag, not statistical significance. Every rate includes numerator and denominator; missing denominators give null. No self-score, learning or promotion follows.

## Reproducible synthetic baseline

Run `npx vitest run project-orchestration.spec.ts research-runtime.spec.ts research-startup.spec.ts max-layer-discovery.spec.ts tests/icv/lifecycle.spec.ts` from the root after installing locked dependencies. The fixed project fixture uses February 1–4, 2025, split at February 2 UTC. Re-reading the same records must yield identical results.

| Measure | Earlier | Later | Interpretation |
| --- | --- | --- | --- |
| Stored results / (results + execution failures) | 1/1 | 2/3 | One failed execution. Confirmed revocations and project cancellations without results are excluded. |
| Complete source linkage / research results | 1/1 | 0/2 | One missing citation, one duplicated ID. Each nonempty finding must link to a citation with source, web URL, ordered timestamps and digest. No independent re-fetch. |
| Approved / reviewed | 0/1 | unavailable | Governor disputed the first result despite intact citations. Neither later result was reviewed. |

A separate repeated task goes from 1/1 approval to 0/1 without losing delivery. Recovery is results so far / interrupted assignments, including outstanding interruptions. Structural completeness uses source linkage for research, the existing parser for discovery and nonempty draft text for completed gateway operations. Other shapes are unassessed. Low confidence is a reported label. Correctness and calibration stay null without independent outcomes and probabilities. Replay checks the evaluation, not deterministic inference or general competence. These fixtures are local measurements only.


<!-- /coderabbit-ai-generated:v1 -->
