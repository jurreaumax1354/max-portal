<!-- coderabbit-ai-generated:v1 -->

# MAX-ECOSYSTEM-UX-001 final baseline

**Repository:** `jurreaumax1354/max-portal`

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7ba0443e9f1e57e8b55cded452ad03066cf2c771d50089698a39d92fc96aa6f6 -->

**Evidence snapshot:** 2026-12-12 19:35 UTC

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:92391f6987df71ca62c987191b87ddf1c75a20bb05dff2d99948200e178ef00e -->

**Phase 0 at this evidence snapshot: blocked.** All five original corrections are on `main`, and the corrected merge has three passing Workers Builds receipts. The earlier failures have no accessible provider logs. The local audit review is not GitHub approval. See [Scope and gate](#scope-and-gate) for the later implementation direction and residual items.


<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

## Verified ancestry

| Record | Commit | Evidence |
| --- | --- | --- |
| WP-UX-004 reference | `c53d0044bda7f79c8bae48d1df5a5de5d356a729` | Portal shell reference, merged through [PR #21](https://github.com/jurreaumax1354/max-portal/pull/21). |
| UX-001 original audit | `eed7f7e1c4510eb273ba5a06d251cfb053f4661d` | Five documents, merged through [PR #22](https://github.com/jurreaumax1354/max-portal/pull/22) at `579dedb1a7f0ef035b0cf2e22a2b2cfb44aa33c6`. |
| UX-001 review corrections | `9b85be1675ed23b7c1b4542648c98b6b4cf5c05b` | The only commit listed in [PR #23](https://github.com/jurreaumax1354/max-portal/pull/23). The corrected audit subtrees at this commit and at the merge are identical. |
| Corrected baseline on fetched `origin/main` | `a69216eb8c5c33f36e3cd6ef88b9ac1a00efd243` | [PR #23 merge commit](https://github.com/jurreaumax1354/max-portal/commit/a69216eb8c5c33f36e3cd6ef88b9ac1a00efd243). Its first parent is `c19a39f8bae8e157742962f75eaecc6a211b9dbf` (the independent MAX-002B merge); its second parent is `9b85be1`. Compared to its first parent, the merge changes only three audit Markdown files. |

Both the original audit and its correction commit are ancestors of the fetched baseline. The difference from PR #23's second parent includes the pre-existing MAX-002B merge; those migrations, tests and recovery documents are outside this package. No restorative PR is required to put the corrections into `main`.

## Finding-to-correction trace

`9b85be1` addresses all five CodeRabbit findings on PR #22. The entries below were checked against the merged text and the implementation.

| Original finding | Correction present on main | Source checked |
| --- | --- | --- |
| [MAX-SIM lookup can succeed without a recorded run](https://github.com/jurreaumax1354/max-portal/pull/22#discussion_r4900150406) | The [companion matrix](MAX-BEMAX-COMPANION-INTEGRATION-MATRIX.md) distinguishes an HTTP 200 with an empty run from evidence that a scenario exists. The panel emits a success message without rendering the tool payload. | [Recorded scenario handler](../../../apps/worker/src/max-sim.ts) and [tool panel](../../../apps/pages/src/components/bemax/BemaxToolPanel.tsx). |
| [BE-MAX route mounts and redirect were ambiguous](https://github.com/jurreaumax1354/max-portal/pull/22#discussion_r4900150411) | The [inventory](MAX-ECOSYSTEM-INTERFACE-INVENTORY.md) identifies `/portal/bemax`, `/bemax`, and `/beemax` as direct mounts. Only `/assistant` redirects in that route family. | [Portal route definitions](../../../apps/pages/src/main.tsx). |
| [Wrong link for the recorded scenario handler](https://github.com/jurreaumax1354/max-portal/pull/22#discussion_r4900150416) | The inventory and [interoperability map](MAX-INTEROPERABILITY-INTERFACE-MAP.md) point to the MAX-SIM handler for `/api/max-sim/games/:id/latest`. | [MAX-SIM page](../../../apps/pages/src/pages/MaxSim.tsx) and [handler](../../../apps/worker/src/max-sim.ts). |
| [USS revision history is not owner-scoped access](https://github.com/jurreaumax1354/max-portal/pull/22#discussion_r4900150418) | The interoperability map distinguishes authenticated staff reads without an owner filter, Governor writes, and immutable past revisions with a configurable owner on a new revision. | [USS API](../../../apps/worker/src/substrate-api.ts) and [revision writes](../../../apps/worker/src/substrate.ts). |
| [Marketplace telemetry proxy has a receiving-side authentication gap](https://github.com/jurreaumax1354/max-portal/pull/22#discussion_r4900150422) | The interoperability map records that the forwarded opaque token grants no identity by itself, the receiver still requires credential validation, and the automation scopes do not allow this GET. A successful service-bound read remains unverified. | [Proxy](../../../apps/worker/src/marketplace-worker.ts), [dispatch](../../../apps/worker/src/index.ts), and [access checks](../../../apps/worker/src/access.ts). |

The [design language](MAX-SHARED-DESIGN-LANGUAGE.md) and [gap analysis](MAX-CROSS-PROJECT-INTERFACE-GAP-ANALYSIS.md) complete the five-document baseline. A fresh local check on `a69216e` passed all **224 local link and anchor occurrences** across the five audit documents. It also confirmed the cited route declarations, Portal and Marketplace HUD mounts, and the unchanged Portal and Marketplace source trees relative to the WP-UX-004 reference. The count excludes this new baseline report and does not claim that 224 external URLs were visited.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f55e95ba0f11605016938ac938e80ab200a3c6a329ad26b5db4ab239a21b347c -->

## Independent review and CI

The original [PR #22](https://github.com/jurreaumax1354/max-portal/pull/22) review by `coderabbitai` produced five minor documentation findings. Each correction is present in the three audited documents changed by PR #23, as traced above. On the correction head, CodeRabbit check `150765717667` was [cancelled after PR #23 closed](https://github.com/jurreaumax1354/max-portal/pull/23#issuecomment-7658270813); its analysis, feedback and publication steps were skipped. Neither PR records a GitHub approval.

**Local independent review:** CodeRabbit Coding Agent reviewer `/root/independent_audit_review` inspected the five actual audit documents at `a69216eb8c5c33f36e3cd6ef88b9ac1a00efd243`, including the three-document correction delta from `c19a39f`, and checked each original finding against source. **Disposition: approve the corrected audit text only.** The reviewer verified all five corrections, independently validated 224 local link and anchor occurrences, and found no substantive new issue in the correction scope.

The reviewer noted one nonblocking clarification: the original interoperability map's local smoke statement about credentials refers to hosted or production credentials. The Portal smoke used synthetic local development sign-in, not hosted authentication. This report records the clarification; the merged audit text remains unchanged.

The local CodeRabbit CLI did not start a review on the exact three-document delta because this task's review setting disabled it. The separate agent's approval is a local result for the audit text; a GitHub approval or a completed CodeRabbit review of PR #23 remains unrecorded.

### Cloudflare Workers Builds

All six records came from the GitHub App `cloudflare-workers-and-pages`. They are external Workers Builds checks, separate from the repository's GitHub Actions workflows. Each GitHub check returned a Cloudflare build link, no diagnostic text and zero annotations. The GitHub Actions log endpoint returned HTTP 404 for each external check ID. Shared cloud Chromium opened the build links but did not expose logs; the dashboard required Cloudflare sign-in. No Cloudflare credentials or settings were changed.

| Worker | PR #22 audit head `eed7f7e` | PR #23 correction head `9b85be1` | Corrected merge `a69216e` | Disposition |
| --- | --- | --- | --- | --- |
| `marketplace` | [Failed 150761582031](https://dash.cloudflare.com/99960cd7f2ea8da54f2a37fa3d8beda3/workers/services/view/marketplace/production/builds/95d5bd24-952e-4f49-8f97-8038299e8e0d) | [Failed 150766271574](https://dash.cloudflare.com/99960cd7f2ea8da54f2a37fa3d8beda3/workers/services/view/marketplace/production/builds/b5bafd18-4830-40a6-b7fd-881f703f9b6b) | [Passed 150766907898](https://dash.cloudflare.com/99960cd7f2ea8da54f2a37fa3d8beda3/workers/services/view/marketplace/production/builds/0117ce2a-252e-4853-9648-209e734cedea) | Main build passed. Historical failure stage and cause unknown. |
| `marketplace-worker-staging2` | [Failed 150761838471](https://dash.cloudflare.com/99960cd7f2ea8da54f2a37fa3d8beda3/workers/services/view/marketplace-worker-staging2/production/builds/55c1744f-14e0-4130-b695-080128a340ac) | [Failed 150766604819](https://dash.cloudflare.com/99960cd7f2ea8da54f2a37fa3d8beda3/workers/services/view/marketplace-worker-staging2/production/builds/07f51581-6cf7-4ef0-b8b0-ab05ffa04583) | [Passed 150767610928](https://dash.cloudflare.com/99960cd7f2ea8da54f2a37fa3d8beda3/workers/services/view/marketplace-worker-staging2/production/builds/0b48ffac-7515-45e0-a9e1-58c30b1a8045) | Main build passed. Historical failure stage and cause unknown. |
| `max-portal` | [Failed 150761258788](https://dash.cloudflare.com/99960cd7f2ea8da54f2a37fa3d8beda3/workers/services/view/max-portal/production/builds/4ed2bea3-822c-42db-8483-3591c17ff870) | [Failed 150765863802](https://dash.cloudflare.com/99960cd7f2ea8da54f2a37fa3d8beda3/workers/services/view/max-portal/production/builds/604e4c40-84b9-4adb-a36d-63f2eb307e14) | [Passed 150767286627](https://dash.cloudflare.com/99960cd7f2ea8da54f2a37fa3d8beda3/workers/services/view/max-portal/production/builds/73e77b62-4173-41ad-b393-57fbb84e8535) | Main build passed. Historical failure stage and cause unknown. |

Both PR heads failed all three checks. Their intervening diff contains only audit Markdown and no application or build configuration changes. All three corresponding Workers Builds passed on the corrected merge commit. Those passing receipts establish the latest observed build result; they do not establish why either PR head failed, or whether the causes were identical. Classifying the historical failures as source or infrastructure issues requires the original Cloudflare logs or an authorized provider-side disposition.

### GitHub Actions and check requirements

- On both PR heads, both Build and test jobs and both migration rollback checks passed, as did workspace typecheck, runtime E2E, OpenAPI validation and contract checks, and Marketplace verification. The PR-head GitHub deployment jobs were skipped. The second [PR #23 Build and test run](https://github.com/jurreaumax1354/max-portal/actions/runs/49015857285) finished successfully after the earlier snapshot.
- On `a69216e`, the separate [Marketplace & MAX-CHESS CI staging job](https://github.com/jurreaumax1354/max-portal/actions/runs/49015870871/job/150765941362) built the Marketplace bundle, then failed at **Apply staging D1 migrations** with Cloudflare authorization error `7403`; its deploy and smoke steps were skipped. The separate [Cloudflare build, test and deploy production job](https://github.com/jurreaumax1354/max-portal/actions/runs/49015870636/job/150766758283) stopped at **Verify release gate and current main** because the run lacked approval for that commit. Asset restore, migrations and deployment were skipped. These logs explain those GitHub Actions jobs only; neither log establishes a cause for the six Workers Builds failures.
- The authorized GitHub branch read reported `main` as `protected: false`, with status-check enforcement off and no check contexts. The repository rulesets listing (including parents) and active rules for `main` returned empty arrays. `gh pr checks 23 --required` reported no required checks. The detailed classic branch-protection and required-status-check endpoints still returned HTTP 403 to this integration. This establishes that **the visible provider records report no enforced checks**. An owner should confirm the complete effective policy if an administrative requirement exists outside those records. The Governor's independent-review and CI decision requirements remain in effect.

<!-- /coderabbit-ai-generated:v1 -->

## Scope and gate

The audit covers the implementations and contracts found **inside `max-portal`**. It does not certify independent MAX repositories, project deployments, hosted inference, customer settlement or cross-origin identity. Previous local Portal and Marketplace Preview observations remain scoped to the documented [UX-001 environment](MAX-ECOSYSTEM-INTERFACE-INVENTORY.md#local-evidence-and-limits).

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5f1abbb91ca019a51cfc55f1a2fa442efb348017f2c85f71cb54781a07c6c83e -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8f714826c2f13fca3c1749defbe352a08dddcfa180ce89ae0c46b3f8cf5fb3ad -->

The corrected baseline and the original five corrections are verified. To close Phase 0, record independent review of the actual corrected audit and resolve or explicitly accept the historical Workers Builds dispositions using authorized evidence. Confirm any administrative policy outside the visible GitHub rules. The 12 December 2026 Governor direction allowed UX-002 implementation despite those residual items. See the [UX-002 integration assessment](MAX-CROSS-PROJECT-INTEGRATION-ASSESSMENT.md) for the subsequent record. The direction did not retroactively close Phase 0, establish deployment authorization or authorize a new deployment.


<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->
