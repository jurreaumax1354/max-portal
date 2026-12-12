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

| Owner and responsible component | Permission, input and output | Evidence, failure and approval |
| --- | --- | --- |
| MAX-MEDIA via [Worker projects](../../../apps/worker/src/routes/projects.ts) | Governor read `GET /api/projects/{id}` → project record including module, status, steps and events. | Match ID and module. Local read time is not an execution receipt. Clear on failure, refresh on expiry. No publish or start authority follows from a read. |
| MAX-SIM [local lab](../../../apps/pages/src/components/max-sim/scenario-lab.ts) and [recorded run reader](../../../apps/worker/src/max-sim.ts) | Staff UI: local scenario parameters → computed comparison. Existing Worker access gate for `GET /api/max-sim/games/{id}/latest` → `{run, rootNode}`. | Local result is an estimate. Use stored run ID, game and creation time for recorded evidence. Null means no record; invalid tree is failure. Correct the ID or reload. Neither read requires Governor execution confirmation. |
| BE-MAX [conversation](../../../apps/worker/src/routes/bemax-console.ts) | Existing staff conversation scope and write checks; conversation ID, message and existing options → reply with optional source information. | Keep sources with the response. Missing provenance stays unknown. On error preserve draft or reconcile conversation history. No command approval is implied by chat. |
| BE-MAX [command handler](../../../apps/worker/src/routes/bemax-commands.ts) and owning tool | Governor-only POST preview with `command` returns read data or a proposal with tool, input, snapshot and expiry. Existing execute requires same actor, proposal ID and explicit confirmation. | Five-minute proposal; changed inputs or expiry require re-preview. Check returned result status/body and replay flag against proposal and audit events. Do not retry an uncertain action as a new proposal without reconciliation. |
| ICVS [capability resolver](../../../apps/worker/src/icvs/capability-resolver.ts) and [project orchestration](../../../apps/worker/src/project-orchestration.ts) | Internal registration lookup takes capability and registry → capability and ICV ID. Project start remains a separate requesting-Governor operation with existing session and lifecycle checks. | Mapping is administrative only. Inactive, archived or mismatched targets block assignment; recheck atomically. Execution needs separate workflow, step and result evidence. Never promote registration to a receipt. |

For each evidence item preserve the source service, subject, operation or correlation ID, time, applicable version, outcome and any limitations the owner supplies. Omit protected fields and label missing provenance unknown. A shared discovery or receipt transport would need separate service-owner and Governor review.
