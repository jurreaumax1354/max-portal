<!-- coderabbit-ai-generated:v1 -->

# Capability and evidence interface 1.0.0

This presentation contract describes the existing [service paths](MAX-INTEROPERABILITY-INTERFACE-MAP.md). It adds no endpoint, dispatcher or grant. A route, registry row, flag or visible button cannot establish operational availability.

| State | Required interpretation and next step |
| --- | --- |
| Read | Show returned data with source, subject and observation time where available. An empty result is not execution. |
| Preview | Show proposed effect, target, inputs, expiry and snapshot. No claim of completion. |
| Confirm | Require deliberate confirmation by the eligible actor for that proposal. Cancel leaves the action unexecuted. |
| Execute | Contract state only. The existing owner rechecks identity, scope, freshness and replay protection before dispatch. Pending is not success. |
| Receipt | Correlate owner response, operation ID, outcome and replay marker. Distinguish accepted/queued from completed. |
| Unavailable | Unsupported, denied, inactive or absent dependency. Suppress restricted details and offer only authorized alternatives. |
| Failed | Report an explicit failure with safe details. Correct input or consult owner before retry. |
| Unknown | Missing proof or ambiguous timeout. Reconcile by ID before resubmitting, especially for writes. |
| Stale | An expired proposal, changed snapshot or aged observation requires a new read or preview and fresh confirmation. |

## Bounded capability register

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:15173878560df8da7f81851ab17b23c39b3ffde2ea3b7e44cf84e93bcc732d7e -->

| Owner and responsible component | Permission, input and output | Evidence, failure and approval |
| --- | --- | --- |
| MAX-MEDIA via [Worker projects](../../../apps/worker/src/routes/projects.ts) | Governor read `GET /api/projects/{id}` scoped to the requesting actor → project record including module, status, steps and events. | Both an absent record and an actor-scope mismatch return 404; the UI cannot tell them apart. Match ID and module and withhold failed project context. A local read is neither a publishing nor an execution receipt. |
| MAX-SIM [local lab](../../../apps/pages/src/components/max-sim/scenario-lab.ts) and [recorded run reader](../../../apps/worker/src/max-sim.ts) | Staff UI: local parameters → comparison. Staff `GET /api/max-sim/games/{id}/latest` → `{run, rootNode}`. The existing BE-MAX tool wraps the same read. | A null run means no completed run was returned, even if a pending run exists. A completed run with a null root is valid run metadata with no nodes. Keep its ID and time. An invalid tree fails. Neither the estimate nor the read proves live telemetry or independent verification. |
| BE-MAX [conversation](../../../apps/worker/src/routes/bemax-console.ts) | Existing staff conversation scope and write checks; conversation ID, message and existing options → reply with optional source information. | Keep sources with the response. Missing provenance stays unknown. On error preserve draft or reconcile conversation history. No command approval is implied by chat. |
| BE-MAX [command handler](../../../apps/worker/src/routes/bemax-commands.ts) and owning tool | Governor-only POST preview with `command` returns read data or a proposal with tool, input, snapshot and expiry. Existing execute requires same actor, proposal ID and explicit confirmation. | Five-minute proposal; changed inputs or expiry require re-preview. Check returned result status/body and replay flag against proposal and audit events. Do not retry an uncertain action as a new proposal without reconciliation. |
| ICVS [capability resolver](../../../apps/worker/src/icvs/capability-resolver.ts) and [project orchestration](../../../apps/worker/src/project-orchestration.ts) | Internal registration lookup takes capability and registry → capability and ICV ID. Project start remains a separate requesting-Governor operation with existing session and lifecycle checks. | Mapping is administrative only. Inactive, archived or mismatched targets block assignment; recheck atomically. Execution needs separate workflow, step and result evidence. Never promote registration to a receipt. |

<!-- /coderabbit-ai-generated:v1 -->

For each evidence item preserve the source service, subject, operation or correlation ID, time, applicable version, outcome and any limitations the owner supplies. Omit protected fields and label missing provenance unknown. A shared discovery or receipt transport would need separate service-owner and Governor review.
