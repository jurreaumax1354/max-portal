<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ce507822efb4d5db60eb2c3710fd5e1f1b51ad782e1c27682e3cbfa3b652576f -->

# MAX-UX-002 cross-project integration assessment

## INTEGRATION-002 · 12 December 2026

[PR #26](https://github.com/jurreaumax1354/max-portal/pull/26) published `966f6ab4c81cbf6cf2aa6d8058b3f313ccdfd7c3` and merged into `main` at `58cc2b4891588d26a8c8b327aa160123fc90b7c0` after #25. GitHub exposed 11 passing checks including CodeRabbit, four skipped deployments and three failed Workers Builds (marketplace, marketplace-worker-staging2, max-portal). No submitted review or inline comment was returned. Check success does not establish approval. Historical results below are retained.

| Area | Evidence and disposition |
| --- | --- |
| MAX-MEDIA | Both project views used to infer no result was saved from an unavailable executor. Fixed: show the linked result or absence of a link and reconciliation IDs. Original incident unresolved; see [recovery record](MAX-EVIDENCE-AND-PROVENANCE-TRACEABILITY.md). |
| MAX-SIM | Tool success previously implied a scenario loaded even for null output fields. Fixed in BE-MAX: distinguish absent, rootless and populated records and reject mismatched games. No production run writer found in this checkout. |
| ICVS | Registration, lease and operation records have distinct meanings. Existing scoped reads now expose workflow, assignment and result references. No general live readiness or independent output attestation inferred. |
| BE-MAX | Explicit tools and confirmed project actions work within separate role checks. Discovery remains bounded to known integrations. |
| Cross-project | Local browser → Worker → D1 empty lookup verified end to end. Populated reads and media reviews verified in separate fixture layers. No claim of hosted execution. |

Governor and service owners: reconcile the original step before considering recovery; identify the MAX-SIM producer and authorize any new write or receipt interface separately. A permission change to align the tool POST with staff GET or a new cross-host readiness feed requires separate review. This package changes neither.

## INTEGRATION-001 baseline

<!-- /coderabbit-ai-generated:v1 -->

Scope: `jurreaumax1354/max-portal`. [PR #25](https://github.com/jurreaumax1354/max-portal/pull/25) head `e67a6e6fa7a13d571850137e34a03ca5124ba93c` merged at `70ac0582ed3495b774f9c4ffc5c8ae40ec4009ab`. Its full 16-file delta matches the published head tree and there were no subsequent main commits at kickoff. Design tokens and the existing Portal shell are retained. The prior review was a CodeRabbit comment; the three external Workers Builds failed on the PR head. The Governor's 12 December direction to implement despite residual Phase 0 evidence gaps does not approve deployment or change historical checks or approval records.

## Review reconciliation and gap register

| Concern | At inspected baseline | Disposition |
| --- | --- | --- |
| [Revocable consent](https://github.com/jurreaumax1354/max-portal/pull/25#discussion_r4900517946) | Outstanding: the checkbox showed effective sharing and was disabled in an outage. | Resolved: preference remains revocable; unavailable context is withheld and opting in while it is unavailable is blocked. |
| Freshness at send (architecture review on PR #25) | Outstanding: the projection could expire after render. | Resolved: shared deadline rule applies at send and render, including delayed UI timers. |
| [Missing MAX-SIM run versus missing root](https://github.com/jurreaumax1354/max-portal/pull/25#discussion_r4900517953) | Resolved in UI, outstanding in the capability contract and parity coverage. | Contract corrected; local D1 and tool tests distinguish pending-only from completed with no nodes. |
| [Project actor mismatch](https://github.com/jurreaumax1354/max-portal/pull/25#discussion_r4900517951) | Resolved in Worker gating, outstanding in documentation. | Documented indistinguishable 404 and retained actor control and local withholding. |
| [HUD import](https://github.com/jurreaumax1354/max-portal/pull/25#discussion_r4900517960) | Outstanding in the prior verification report. | Corrected runtime import record and [direction](MAX-BEMAX-CONTEXT-INTEGRATION.md). |
| [Governor direction trace](https://github.com/jurreaumax1354/max-portal/pull/25#discussion_r4900517958) | Outstanding: baseline conclusion still described implementation as blocked. | Linked the [historical baseline](MAX-ECOSYSTEM-UX-001-FINAL-BASELINE.md) to this decision record; formal review and CI uncertainty remain. |
| Reasoning observation vs health; catalog vs data | Outstanding: a failed status refresh could leave a positive provider badge and declarations could imply records were available. | Provider details withheld on read failure; refresh and catalog copy state what the endpoints supply. |
| Live ICV and provenance; general capability discovery | Partial: local catalog/registry and recorded states; no Worker live adapters on the traced routes. | Keep unavailable and declaration states. Follow up with service owners for read evidence, freshness and supported per-actor discovery. |

## Decisions outside this package

The Governor and owning services would need to approve any new attested capability transport, durable cross-host provenance, or intentional exposure of protected evidence. Whether external hosts have these facilities is unknown from this repository. The historical deployment authorization and formal independent Phase 0 review remain residual items. Hosted health, research, ICV execution and deployment were not exercised.

See the [ownership and interface matrix](MAX-CAPABILITY-INTEGRATION-MATRIX.md), [workflow evidence](MAX-EVIDENCE-AND-PROVENANCE-TRACEABILITY.md), [companion integration](MAX-BEMAX-CONTEXT-INTEGRATION.md) and [verification report](MAX-UX-002-INTEGRATION-VERIFICATION.md).
