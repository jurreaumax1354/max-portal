<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-RECONCILE-002 · Custody and readiness decision

15 December 2026 UTC · **001 recoverable; historical exports unresolved; live runtime authorization outstanding.** Both formats restored the expected implementation from a base-only Git store, separately for each of two locations. No application, test, schema, API, deployment, permissions, learning or runtime configuration change.

| Record | Decision |
|---|---|
| [Artifact custody and reproducible restores](MAX-COGNITIVE-RECONCILE-002-ARTIFACT-CUSTODY.md) | 4/4 restores passed. Keep prerequisite B. New recovery subdirectory only; two local locations are not independent off-site backups. |
| [Historical source matrix](MAX-COGNITIVE-RECONCILE-002-HISTORICAL-RECOVERY.md) | 0/3 original exports received. Original workspace custodian must supply source or authoritative location. |
| [Implementation versus readiness](MAX-COGNITIVE-RUNTIME-INTEGRATION-001.md) | Optional scoped adapters present. Runtime operator, provenance owner, independent evidence custodian and live bindings unconfirmed. |
| [Runtime test plan](MAX-COGNITIVE-RUNTIME-INTEGRATION-001-TEST-PLAN.md) | Local fixtures and acceptance observations; outstanding challenges explicitly marked. |

## Repository state and publication

Clean entry on `coderabbit/max-cognitive-repository-audit/c6b60741`. Local and advertised task branch H `e42be4c94b87e8bc18c8db09ae0995bd4678562f`. `git fetch origin main`, `git ls-remote origin refs/heads/main refs/heads/coderabbit/max-cognitive-repository-audit/c6b60741` and `gh pr view 57 --json mergedAt,mergeCommit,headRefOid,state` establish that [PR #57](https://github.com/jurreaumax1354/max-portal/pull/57) already merged at 2026-12-15 00:36:33 UTC. Observed main M `da9019feef838940f5d6619b49a2da2648440460` has H's tree. B is the historical #56 prerequisite, no longer remote tip. The 002 local package adds only five records and two byte copies atop H. No 002 push, PR or merge. To identify the local package use `git log -1 --format='%H %T %P' -- docs/architecture/audits/MAX-COGNITIVE-RECONCILE-002.md` on the task branch.

## Verification ledger

Ubuntu 26.04, Node 24.21.0, npm 11.19.0, Git 2.53.0. Locked dependencies SHA-256 `0d71e010a3f95b458ae412ab54feaf08a8fef25465cc5190a1331a8a1f70ccc0`. Exact revision keys in custody record. Commands from repository root. No adding overlapping counts.

- **New on H:** 2/2 Playwright tests, 0 failed, 0 skipped, 15.5 s. Exact command in test plan. `npm run dev:pages`, shared cloud Chromium via `coderabbit-agent-browser`, local Playwright Worker and intercepted responses. Wrangler warns AI bindings can be remote; no hosted inference exercised. The scenarios cover status, recovery display and approval visibility, not an actual host. Git recovery results in custody record.
- **Reused from [001 ledger](MAX-COGNITIVE-RECONCILE-001.md):** `git diff --stat 41ac690a origin/main` shows only five Markdown files; H and M share a tree. No changed application, test, lock or build configuration in 002. R `node_modules/.bin/vitest run --maxWorkers=2`: 976 passed, 1 failed, 0 skipped, 128 files. R previous four-spec browser selection: 11/11 passed. `npm run typecheck`: 3/5 workspaces passed, four diagnostics. `npm run build`: exit 2 at Pages, Marketplace not reached. These are earlier results on R, not a green M build or fresh reruns.
- **Separate controls from 001:** requested `ecae73f` archive plus implementation patch: 274/274 selected, 5/5 typechecks, both apps built (chunk warnings over 500 kB). MAX-CORE `npm run test -w max-core`: 68/68 on unchanged core inputs at 001's intermediate revision. See linked ledger for intermediate diff hash and exact selected commands. No new whole-suite, typecheck or build run for documentation and byte copies.

## External integration dependency — preserve #56

Untouched B `c4ffbc8a111ca63c91fb7ddd0010a11ccd5bd3bb`, isolated `/tmp/reconcile-base` archive in 001: `node_modules/.bin/vitest run --maxWorkers=1 apps/worker/test/sports-platform.test.ts` exited 1 (5 passed, 1 failed, 0 skipped): “reconstructs research from the same historical boundary”; `apps/worker/src/sports-dossier.ts:22` destructures version from missing configuration. `npm run typecheck` exited 2: `apps/pages/src/pages/sports/GameCenter.tsx:2` missing `DossierView` export; `apps/worker/src/sports-investigation.ts:35` two arguments instead of three and missing `gameCenter`; line 40 implicit any. R build failed on the Pages diagnostic. Preserve the [original record](MAX-COGNITIVE-RECONCILE-001.md); no fresh untouched-M reproduction claimed.

Repository owner `jurreaumax1354` authored and merged [#56](https://github.com/jurreaumax1354/max-portal/pull/56) per `gh pr view 56 --json author,mergedBy,url,headRefName`. Route to that owner for a separate MAX-SPORTS correction on current main (originating branch `coderabbit/max-sports-repository-audit/4552b5cc`); no more specific maintainer confirmed. Reproduce before repair, then repeat the sports test, full root suite, workspace types and both builds. No sports work imported or changed here.

## Decision

Retain the prior [P4 dossier](MAX-COGNITIVE-RECONCILE-001-P4-REVIEW-DOSSIER.md), historical failures, staging authorization and production gates unchanged. P4 requires Governor-appointed independent human review and recorded Governor acceptance. P5 implementation/activation and P7 collective adoption remain gated. Next obtain source custody and named host/evidence responsibilities, complete planned local challenges and seek separate, bounded connection authority before any operational trial. No historical retry, external activation or release approval.
