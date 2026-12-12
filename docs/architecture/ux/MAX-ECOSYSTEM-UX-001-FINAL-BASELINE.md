<!-- coderabbit-ai-generated:v1 -->

# MAX-ECOSYSTEM-UX-001 final baseline

**Repository:** `jurreaumax1354/max-portal`

**Evidence snapshot:** 2026-12-12, 19:27 UTC

**Phase 0 disposition:** The corrected audit is present on `main`. Independent review of the corrections was cancelled, and CI does not establish that the gate passed. UX-002 implementation remains pending.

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

## Independent review and CI

GitHub PR and per-commit check records were read separately. A successful CodeRabbit check means the review ran; it does not establish approval or resolution of its findings.

| Evidence lane | PR #22, audit head `eed7f7e` | PR #23, correction head `9b85be1` |
| --- | --- | --- |
| CodeRabbit and review decision | CodeRabbit completed and posted five findings. No approval recorded. | [CodeRabbit cancelled the review because the PR closed](https://github.com/jurreaumax1354/max-portal/pull/23#issuecomment-7658270813). No completed review or approval recorded on the corrections. |
| GitHub Actions | Both Build and test jobs, both typechecks, runtime E2E, OpenAPI validation/contract, Marketplace verification and migration rollback checks passed. | One Build and test and its rollback passed, as did both typechecks, runtime E2E, validation/contract and Marketplace verification. A [second Build and test run](https://github.com/jurreaumax1354/max-portal/actions/runs/49015857285) was in progress at capture. |
| GitHub Actions deploy jobs on PR heads | Staging and production jobs skipped. | Reported staging and production jobs skipped. |

The exact required-check list could not be confirmed: the GitHub branch-protection endpoint returned HTTP 403 for this integration, and the branch rules endpoint returned no rules. The visible check results above are not proof that all required checks were met.

### Workers Builds disposition

| Cloudflare check | Original PR #22 head | PR #23 correction head |
| --- | --- | --- |
| `Workers Builds: marketplace` | Failed | Failed |
| `Workers Builds: marketplace-worker-staging2` | Failed | Failed |
| `Workers Builds: max-portal` | Failed | Failed |

The PR heads and their merge commits have separate receipts. On the [PR #22 merge commit](https://github.com/jurreaumax1354/max-portal/commit/579dedb1a7f0ef035b0cf2e22a2b2cfb44aa33c6/checks), a Marketplace Workers Build passed; the other two Workers Builds had no receipt in the queried check runs. The GitHub production Worker job failed and the staging job was cancelled. On [the corrected merge commit](https://github.com/jurreaumax1354/max-portal/commit/a69216eb8c5c33f36e3cd6ef88b9ac1a00efd243/checks), GitHub recorded a failed staging deploy job, a skipped Marketplace production deploy job and a successful Build and test job. Other merge-commit jobs were still updating when queried.

The three failures recurred on the correction head, so they are not verified as resolved. The PR #23 first-parent diff contains Markdown only; it changes no build inputs, Wrangler files, or workflows. The Workers Builds check output supplies build IDs but no failure reasons. Causation and hosted remediation remain unverified. This audit did not change or retry hosted jobs, schedule settings or deployments.

## Scope and gate

The audit covers the implementations and contracts found **inside `max-portal`**. It does not certify independent MAX repositories, project deployments, hosted inference, customer settlement or cross-origin identity. Previous local Portal and Marketplace Preview observations remain scoped to the documented [UX-001 environment](MAX-ECOSYSTEM-INTERFACE-INVENTORY.md#local-evidence-and-limits).

The corrected baseline and all five documentation corrections are verified. The remaining gate requires completed independent review of the corrected audit and a recorded disposition for the outstanding CI checks. Phases 1–4, including token adoption, context fixtures and new interface docs, remain unstarted. No application code, backend API, database or deployment was changed to establish this baseline.
