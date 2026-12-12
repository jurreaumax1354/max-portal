<!-- coderabbit-ai-generated:v1 -->

# Portal-OS1 design system

The [Portal stylesheet](../../../apps/pages/src/styles/portal-shell.css) owns tokens for the staff shell. The shared surface colors are canvas `#10141e`, rail `#151a26`, panel `#1c2332`, raised controls `#242d40`, border `#384258`, primary text `#eff2fc`, and secondary text `#b8c4da`. Use violet for intelligence, blue for navigation and focus, mint for execution, and amber for controls that need attention. A color in the navigation describes a domain; it does not report health.

| Primitive | Use |
| --- | --- |
| Header | Use the shared breadcrumb, then a single page title with a plain-language description and relevant actions. Keep titles visible when a panel narrows the workspace. |
| Navigation | Use the named groups and existing SVG Icon component. Pair icons with text and mark the current destination with `aria-current`. |
| Cards | Use the shared panel surface, thin border, 12px radius and responsive spacing. Keep domain renderers and graphs inside these surfaces where practical. |
| Tables | Keep real table headers and scroll wide tables inside `.table-wrap`; never make the entire shell scroll horizontally for a table. |
| Forms and dialogs | Use labeled controls, native validation where applicable and a visible focus ring. Use inline review panels for BE-MAX commands; specialized dialogs keep their own focus and dismissal behavior. |
| Status and alerts | Report the sourced state in text. Use status announcements for loading and results and an alert for errors; state when a prior result is stale. Never infer live availability from a menu, local demonstration or catalog entry. |
| Empty and loading states | Use AsyncState for pending reads and errors. A successful empty result describes what has not been recorded and any applicable next step. A service error is distinct from an empty list. |

Rotate layout at 1200px: the companion goes from a bounded right rail to inline content. The primary navigation becomes a native disclosure at 760px. The centre container reflows common grids based on its actual width rather than the whole viewport. Spatial HUD and the customer Marketplace use their own styling. Digital Twin graphs, recorded sports, MAX-GAMES renderers and specialized simulations retain their interaction models.
