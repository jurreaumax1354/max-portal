<!-- coderabbit-ai-generated:v1 -->

# MAX workspace context 1.0.0

[Portal's resolver](../../../apps/pages/src/routes/workspace-context.ts) still consumes the [role-filtered route table](../../../apps/pages/src/routes/workspaces.ts). `portableContext` projects that local result for the [companion](../../../apps/pages/src/components/bemax/BemaxHud.tsx). This is a display model, not a new transport. Never accept it as an authenticated claim.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:6756e94a064ac7db46ca1664838256fc5a7a14cbbed267f583897bfa64fcf04b -->

| Field | Semantics |
| --- | --- |
| version | `1.0.0`. Add optional fields in minor versions. Change identifiers, units, consent or field meanings only in a new major. Treat unsupported versions as unknown and private. |
| workspaceId, label | Canonical `portal-os1:<workspace key>` and registry label. Aliases such as `/assistant` and `/bemax` resolve to the same identity. Do not derive identity from translated copy. |
| projectId | Ecosystem namespace, e.g. `max:media`, `max:sim`; default host `max:portal-os1`. A selected record ID is a separate object, never the project namespace. |
| source | `portal-os1:router` for the visible route, `portal-os1:project-panel` for a published selection or its error. Neither proves runtime availability. |
| object | Optional `{kind: "Project", id, observedAt}`. Timestamp is Unix milliseconds of local successful read, not server modification time. Only an authorized matching loaded record qualifies. A URL reference stays a local hint. |
| freshness | `current` describes the resolved route or latest accepted observation; `missing` means no host; `unknown` includes hidden/unrecognized routes and legacy records without time. `stale` at 30 seconds since read (three 10-second polls); `unavailable` on load error, foreign media module or invalid time. Suppress unusable objects. Re-evaluate on refresh or navigation; do not cache snapshots. |
| sharing | `private` by default. Only `workspace-label` may prefix chat, while current and opted in. The checkbox represents the revocable preference; the context details show its effective sharing. Submission rechecks the observation time even if the expiry timer has not run. A hidden route yields no label, workspace, project or object. |

<!-- /coderabbit-ai-generated:v1 -->

**MAX-MEDIA.** `/portal/mission-control?domain=max-media#projects` remains Governor-only. [ProjectPanel](../../../apps/pages/src/pages/mission-control/components/ProjectPanel.tsx) publishes the selected read through the existing provider. The module must be `max-media` on this route. An unrelated stored selection cannot stand in for that project. Publishing context does not publish content.

**MAX-SIM.** `/portal/max-sim` maps to `portal-os1:sim` with no inherited Mission Control object. Scenario inputs and stored results stay in MAX-SIM. Expansion does not navigate or change the selection.

**Five separate decisions.** Context describes the view. Role policy and the Worker determine permission. The existing checkbox expresses consent to include the current workspace name across navigation in the mounted companion; Read Only cannot send. Capability comes from the responsible service. Execution requires its own authority and confirmation. Neither a project nor consent supplies a capability. The existing conversation request still carries the prompt unchanged or `Workspace: <label>\n\n<prompt>`; the projection, URL, role and project details are never appended. [Fixtures](../../../apps/pages/src/api/__tests__/workspace-context.test.ts) cover denial and freshness; [browser tests](../../../tests/playwright/portal-shell.spec.ts) capture actual requests.
