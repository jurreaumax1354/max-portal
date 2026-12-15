<!-- coderabbit-ai-generated:v1 -->

# MAX-CHESS · Defect register

Scope: verified product defects on `c3d93b8` and locally corrected in this audit. Severity counts cover distinct product defects. External release failures, gaps in assurance and test harness corrections are tracked separately.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f230c9c1de36a021f7fe90f14aac407a87ab389da0dccfb73a10d02814ede361 -->

| ID | Severity | Defect on main | Local resolution | Evidence |
|---|---|---|---|---|
| MC-01 | High | `MainLayout.openCompanion` wrote to an undeclared ref, failing TS2304 and interrupting keyboard opening. | Removed the stale assignment. Existing layout effect retains focus on reveal. | GitHub main build, typecheck and runtime failures; local builds and portal-shell.spec.ts:46 keyboard pass. |
| MC-02 | High | A load begun on an empty review could replace games added while waiting. A late save could also imply newer edits were saved. | Compare the batch change counter at completion. Cancel on unmount, preserve newer edits and distinguish the version acknowledged. | Three delayed-response UI regressions, including route exit and remount. |
| MC-03 | Medium | An unresponsive review request left account controls busy indefinitely. | Abort after 15 seconds, clear the timer and release controls. Explain that the account result may be unknown; no automatic write retry. | Fake-clock abort and successful reload test. |
| MC-04 | Medium | A malformed success body could be reported as saved, deleted or absent. | Require a nonempty revision for save, an explicit deletion flag and a complete load pair or two nulls. | Malformed acknowledgement and stale-revision tests. Delete fixture aligned with actual Worker response. |
| MC-05 | Medium | Arena accepted FEN but only offered full-line PGN download. | Export the displayed board, including a historical frame, as a separate .fen file. | Download contents and unaffected live game verified by Playwright. |

<!-- /coderabbit-ai-generated:v1 -->

**Totals:** 0 critical, 2 high, 3 medium, 0 low. All five repaired locally; publication and post-merge CI remain outstanding. The FEN regression initially used a relative navigation URL unsupported by the shared fixture. Using the configured absolute URL fixed the test; assertions and timeouts were preserved.

## Separate release risks

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:380134f0366c662e5fe8087d14933a89f4f0f4b665c479d912ac6e0c9b1c3cc3 -->

Cloudflare staging returned 7403. The provider must identify the appropriate account and authorized deployment configuration. Three external PR worker builds failed without sufficient detail for attribution. No changes to production configuration are proposed here. Native graphics, deployed session enforcement, isolated DB acceptance and historical trace adjudication remain open. Physical touch, screen-reader testing, gradient contrast and hardware frame timing remain manual work. See PHASE-2-GATES.md and FEATURE-MATRIX.md for boundaries and partial capabilities.

## Remediation integration verification

All five fixes remain in `4bb0deff09d76e094de86e28937805f7436668c9`. Rechecked all five changed application/test paths against the merge base. Nine added unit/integration cases passed: delayed load, stalled request/recovery, response acknowledgement, four promotion/undo cases, delayed save and a late response after navigation. The cloud Chromium FEN test verified exact replay FEN content and preservation of the live board. Both production builds passed, including compilation of the Portal focus repair. All five dispositions remain **fixed locally, pending publication and hosted verification**.

<!-- /coderabbit-ai-generated:v1 -->
