<!-- coderabbit-ai-generated:v1 -->

# MAX portable design contract 1.0.0

The [UX-001 comparison](MAX-SHARED-DESIGN-LANGUAGE.md) describes the starting point. This contract extracts the [Portal reference](../design/WP-UX-004-INTEGRATED-PORTAL.md) into opt-in values and behaviours. It requires no React, shared session, network access or central component runtime. A host maps [semantic roles](MAX-DESIGN-TOKEN-SPECIFICATION.md) to its own controls and tests the result in its own environment.

| Primitive | Host behaviour |
| --- | --- |
| Workspace | Show host, active workspace and one main heading. Keep specialist tools mounted during in-place expansion. Restore draft, scroll and focus on return. |
| Navigation | Group by purpose, filter by existing role policy before rendering, label the current destination programmatically and visually. Keep direct route guards. A disclosure must work by keyboard. |
| Panel / card | Use rail for navigation, surface for grouped work, raised for selection or nested controls. Use the 12-unit radius and multiples of the 4-unit step. A heading names each group; cards need an explicit link or button to act. |
| Form / dialog | Keep a visible label and associated error text. Hover must have a keyboard equivalent. Use a 2-unit visible focus outline with offset; native disabled controls must not activate. Explain unavailable actions. Label dialogs, contain modal focus, support dismissal and restore the invoking control. |
| Status | Use text plus optional colour: info for context, success for a confirmed outcome, warning for stale or pending, error for failure, muted for unknown. Announce changes politely, reserve alerts for urgent errors. Show source and observation time when available. Follow the [evidence rules](MAX-CAPABILITY-EVIDENCE-INTERFACE.md). |

Use body text at host default size, small text for secondary labels and heading type for titles. Meet 4.5:1 for normal text, 3:1 for large text and meaningful control boundaries. Support text resizing, reduced motion and reflow at 320 CSS pixels. Never rely on subdued decorative borders for focus. Native applications should preserve system text scaling and semantic actions.

Portal shows a companion rail from 1120 CSS pixels, stacks the optional companion before the workspace below that width, and collapses navigation below 960. Keep Escape and launcher focus restoration. Other hosts choose breakpoints by usable content width; a game scene need not mount staff navigation. [Ownership and exceptions](MAX-SHARED-COMPONENT-OWNERSHIP.md) govern adoption.
