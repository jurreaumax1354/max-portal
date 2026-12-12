<!-- coderabbit-ai-generated:v1 -->

# Shared component ownership · MAX 1.0

Scope: `max-portal` only. These are adoption boundaries, not attestations about external repositories. See the [interface inventory](MAX-ECOSYSTEM-INTERFACE-INVENTORY.md) and [companion matrix](MAX-BEMAX-COMPANION-INTEGRATION-MATRIX.md).

| Owner | Retained responsibility | Permitted reuse |
| --- | --- | --- |
| Portal-OS1 | Staff shell, navigation, role-filtered routes, forms, panels, focus restoration and workspace publisher | Maps [values](MAX-DESIGN-TOKEN-SPECIFICATION.md) to local CSS; provides a local projection to BE-MAX. |
| BE-MAX | Conversation, opt-in label, evidence presentation and decision prompts | Reads the projection only. Spatial HUD has its own mount. The Worker governs commands. |
| MAX-MEDIA | Media project semantics and module identity | Uses the Mission Control project reader; no new publishing endpoint. |
| MAX-SPORTS | Specialist observations, fixtures, predictions and charts | May map text, focus and evidence roles; retains sports controls. |
| MAX-GAMES | Game scenes, world interaction and input models | May translate values to native themes; no SELENE runtime adoption. |
| MAX-SIM | Scenario lab, comparisons and recorded trees | Supplies workspace identity, keeps its own inputs and model. |
| MAX-CORE / ICVS | Core calculation and replay contracts / capability resolution, orchestration and verification | Supply evidence through owned contracts; no UI import into execution services. |
| Marketplace | Customer shell, HUD, identity, purchase and payment flows | Independent of staff Marketplace operations. No staff context, credential bridge or companion injection. |

Dependency direction: a host consumes static values. Its existing router supplies a local view to its companion. Only an authorized service client contacts the owning service. Tokens import nothing, and host adapters must never import another host's shell. Adoption requires the receiving owner's decision, accessibility checks, and separate review of any proposed transport or permissions.
