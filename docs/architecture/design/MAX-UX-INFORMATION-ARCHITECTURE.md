<!-- coderabbit-ai-generated:v1 -->

# MAX UX information architecture

The staff shell separates ecosystem navigation, the active workspace and the BE-MAX companion. It gives each destination one placement in the primary navigation. Embedded shortcuts and tabs can still serve local tasks.

| Group | Destinations |
| --- | --- |
| Home | Dashboard. The existing brand link still resolves the role-dependent home: BE-MAX for Governor, MAX Universe for other staff. |
| Intelligence | BE-MAX workspace, Intelligence reports, Spatial HUD. |
| Control | Governor console, Mission Control and workflow history, Security Center, Approvals, Governance. |
| Execution | Pipeline, Product factory, Execution workers, Runtime, Publishing. |
| Ecosystem | MAX Universe and division centres, Universe-MAX, MAX-SPORTS and the suite, MAX-GAMES, MAX-SIM and its MAX-CORE-backed lab, MAX-MEDIA projects, Institute and USS, Module catalog, Architect. |
| Products | Products and product details, Marketplace operations, ecosystem and product Digital Twin. |
| Insights | Portfolio, Analytics, Revenue, Recommendations, Forecasting. |
| Configuration | Departments, Settings. The account area states the authenticated staff role and contains Sign out. |

The full [route inventory](PORTAL-OS1-DESIGN-AUDIT.md) includes aliases and component consumers. The display resolver maps known paths and aliases back to their group. A known MAX-MEDIA filter selects its own label; unrelated query strings, resource IDs, hash fragments and arbitrary workspace data do not determine the label. Product twins are grouped with the Digital Twin, and sports child pages with MAX-SPORTS. No new MAX-CORE or MAX-MEDIA server route is required.

Visibility mirrors the existing Governor gates for the protected surfaces. An absent link is a presentation choice, while a direct visit still hits the route guard and all writes hit Worker policy. Sports tabs, workflow IDs, product/division IDs and filters remain on their existing URLs. The full intelligence workspace is `/portal/bemax`; all existing BEEMAX links still work.
