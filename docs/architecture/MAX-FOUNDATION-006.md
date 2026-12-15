<!-- coderabbit-ai-generated:v1 -->

# MAX-FOUNDATION-006 · WP-F01 repository and authority baseline

**Snapshot: 14 December 2026, 03:43–03:44 UTC.** Cite `MAX-FOUNDATION-006 / WP-F01` plus both source SHAs below. This is a historical source freeze, not a branch lock, a release or a transfer of authority. [Data and service register](MAX-FOUNDATION-006-DATA.md) forms part of this baseline.

## Authority and changes since FOUNDATION-005

| GitHub owner / repository | Repository ID | Default and remote HEAD | Local state before documentation | Delta from 005 |
|---|---:|---|---|---|
| [jurreaumax1354/max-portal](https://github.com/jurreaumax1354/max-portal) | 1490716091 | `main` · `b47da4b53a4d063d9aceb55e50d6615e2f61fcc1` | Clean `coderabbit/max-ecosystem-architecture-audit/53118c0a` at the same SHA | Unchanged |
| [jurreaumax1354/plnanetary-max](https://github.com/jurreaumax1354/plnanetary-max) | 1493946931 | `main` · `ed19a0654ef474778a315d95a2d603e45b1a7088` | Clean `main` at the same SHA | Unchanged |

Both are public, non-archived repositories. GitHub reports max-portal as a non-fork and **plnanetary-max as a fork of `maxjurreau/plnanetary-max`** (parent and source). This qualifies 005's description of an independent implementation: runtime separation does not establish upstream ownership. The named fork is the requested baseline, not authority over its parent. No upstream inspection, synchronization or adoption is implied. The Planetary Worker is named `planetary-max`; preserve the repository spelling. No SHA discrepancy. The shared D1 rationale is now documented; live bindings remain unverified.

**Method.** At each origin compare `git remote get-url origin`, `git status -sb`, `git rev-parse HEAD` and `git ls-remote --symref origin HEAD 'refs/heads/*' 'refs/tags/*'` with GitHub GET `/repos/{owner}/{repo}` and `/branches/main`. Read `/pulls?state=open&per_page=100`, the 20 most recently updated closed PRs, `/releases?per_page=100`, `/rules/branches/main` and `/branches/main/protection`. Compare Portal first-parent history with merged PRs; for the shallow Planetary checkout check `/commits?sha=main&per_page=30`. Snapshot is scoped to these two repositories, not a private account census.

### Merge and release register

- Portal: one open, non-draft [PR #29](https://github.com/jurreaumax1354/max-portal/pull/29) proposes reverting the cognitive assessment from #28. Source is the `revert-28-…` ref below, target `main`. It is not part of the baseline. Check overlap before cognitive or governance changes. Latest three first-parent merges:

| PR | Merged UTC | Result on main |
|---|---|---|
| [#51](https://github.com/jurreaumax1354/max-portal/pull/51) | 2026-12-14T02:55:13Z | `b47da4b53a4d063d9aceb55e50d6615e2f61fcc1` |
| [#50](https://github.com/jurreaumax1354/max-portal/pull/50) | 2026-12-14T01:35:52Z | `09f606b7d018ab19eeccba0c1dae72ae16686f45` |
| [#48](https://github.com/jurreaumax1354/max-portal/pull/48) | 2026-12-14T00:39:52Z | `f2a720528badbcd509da30253adf23ee35c11a65` |

- Planetary: no open or closed PRs returned, one parentless `source repo import` commit, no merge on main.
- Neither origin advertised a tag or returned a visible GitHub release. Neither SHA proves deployment. For both defaults the branch summary returned `protected=false`, required status enforcement `off`, empty contexts/checks and no applicable rules from the rules endpoint. Detailed protection returned **HTTP 403** on both. Do not infer administrative policy or approval from these results.
- Portal has Actions for Cloudflare build/tests and rollback verification, Marketplace/Chess, MAX-CORE, OpenAPI, runtime E2E and workspace typecheck. These are defined jobs, not verified required checks. No Actions workflows or CODEOWNERS found in Planetary; no CODEOWNERS found in Portal. Repository ownership does not establish individual component maintainers.
- [Portal CI](../../.github/workflows/cloudflare-ci.yml) permits main push/dispatch behind `PORTAL_RELEASE_APPROVED_SHA` and checks. [README](../../README.md) names Workers Builds; confirm active publisher and reviewers. [Marketplace CI](../../.github/workflows/ci-marketplace.yml) can migrate and deploy staging on a main push, including documentation changes; production requires main dispatch, `MARKETPLACE_CATALOG_RELEASE_APPROVED_SHA`, current main and catalog check. Preserve [release gates](../PRODUCTION_CI_RELEASE_GATE.md) and [Marketplace deployment procedure](../09_MARKETPLACE_DEPLOYMENT.md). No push or workflow activation is necessary to freeze this record.

## Component authority matrix

P = `jurreaumax1354/max-portal`; N = `jurreaumax1354/plnanetary-max`. Paths locate source responsibility at the frozen SHA. “Target” identifies an architectural proposal, not a deployed component or an appointed human owner. No separate canonical domain repository is established by these two trees.

| Component | Source / class | Responsible boundary and evidence |
|---|---|---|
| MAX-CORE | P · implemented | `max-core/index.ts`, `max-core/contracts/index.ts`, package 0.2.0. Portable identity, state, events, runtime, simulation, registry and storage. Do not duplicate engines. |
| MAX Universal Accessibility | No implemented global owner · target P | `registries/modules/index.json`, `registries/topology/topology.json` and `apps/worker/src/routes/ecosystem-routing.ts` are declarations/classification. No existing `MAX_UNIVERSAL_ACCESS` definition found. Proposed Institute policy in `registries/governance/ecosystem-policy.v1.json` and portable types in MAX-CORE await ratification. Discovery eligibility grants no resource access. |
| MAX-INSTITUTE | P · policy target and implemented UI | [Command plane](max-institute-command-plane.md), `apps/pages/src/pages/Institute.tsx`, `uss/contracts.ts`. Institutional standards; the screen is not the authority. |
| Governor authorization | P · implemented staff controls | `apps/worker/src/access.ts`, `staff-jwt.ts` and `routes/staff-auth.ts` under the same source root. Validate staff and route permission independently of ownership titles. |
| PORTAL-OS1 | P · implemented | `apps/pages/` and `apps/worker/src/index.ts` provide private operations; `portal-os/` supplies intelligence calculations. |
| MAX-MARKETPLACE | P · implemented | `apps/marketplace/`, `apps/worker/src/marketplace-worker.ts` and `customer-auth.ts`: storefront and customer realm. |
| BEEMAX | P · implemented subsets | `apps/worker/src/routes/bemax-commands.ts`, `apps/worker/src/bemax/` and `services/beemax-model/`: proposals, coordination and provider adapters. |
| ICV / ICVS | P · implemented subsets | `icvs/`, `services/icv-registry/transitions.ts`, `apps/worker/src/icvs/capability-resolver.ts` and `apps/worker/src/project-evidence.ts`: assignments, selection, policy and receipts. |
| MAX-SPORTS | P · partial | `services/sports-v2/telemetry.ts`, `apps/worker/src/routes/sports.ts`; `registries/modules/max-sport.json` still planned. Preserve max-sport alias for max-sports. |
| MAX-GAMES | P · partial | `apps/pages/src/pages/MaxGames.tsx`, `icvs/games-project-plan.ts`, `apps/selene_wanderer/`: workspace, plan and offline prototype, not verified production build authority. |
| MAX-CHESS | P · implemented in Marketplace | `apps/marketplace/src/chess/`, `apps/worker/src/chess-reviews.ts`: game and customer-scoped notes. |
| MAX-COMMERCE | P · distributed functionality | `apps/worker/src/marketplace.ts`, `marketplace-downloads.ts`, `apps/customer-payments/`: orders, access and test payments. No independent commerce service authority inferred. |
| MAX-SIM | P · read projection | `apps/worker/src/max-sim.ts` reads completed scenarios; does not own the Planetary cognitive SIM. |
| MAX-REALITY | P · planned | `services/api-gateway/src/modules/catalog.ts` lists an intelligence module; runtime owner unverified. |
| MAX-VIRTUAL | P · declaration | `registries/modules/index.json`; no verified executor or independent owner. |
| MAX-MATH | P · planned | `services/api-gateway/src/modules/catalog.ts` lists computation; runtime owner unverified. |
| Planetary MAX | N · separate implementation | `src/index.ts`, `kernel/boot.py`, `identity/registry.py`, `governance/engine.py`, `maxos_bridge/universe.py`. Local roles, optional universe adapter. No established authority over P. |

## Dependencies and existing contracts

```mermaid
flowchart TD
  subgraph P[max-portal]
    Staff[Staff] --> Portal[Portal Worker]
    Customers[Visitors and customers] --> Market[Marketplace Worker]
    Portal --> ICV[ICVS and project orchestration]
    Portal --> Core[MAX-CORE and gateway contracts]
    Portal --> DB[(Production4 D1)]
    Market --> DB
    Market -->|sports GET| Portal
    Stage[Marketplace staging] --> SD[(Staging D1)]
    Stage -->|same named sports binding| Portal
    Executor[Standalone project ICV] --> ED[(Production1 D1)]
    Payments[Test payments] --> TD[(Test D1)]
  end
  subgraph N[plnanetary-max]
    H[Hono Worker] -. configured bridge required .-> K[Python kernel]
    K --> L[Local state and optional universe adapter]
  end
```

No demonstrated runtime or package dependency between P and N. Within P preserve `openapi/openapi.yaml`, `contracts/routing.api.json`, `contracts/workflows.api.json`, `contracts/error-catalog.json`, `services/api-gateway/src/services/contracts.ts` and the MAX-CORE exports. Keep D1 migration 0029's four fixed targets (research, analysis, writing, review) separate from future directory descriptors. The [integration contract](../07_MAX_ECOSYSTEM.md) reserves distinct `/api/products` responses on each origin, `CUSTOMER_IDENTITY`, `PAYMENTS`, `DOWNLOADS` and the factory evidence protocol. No global contract may substitute for local entitlements or a completed operation receipt.

## Governance and identity

[Architecture authority](../PORTAL_OS1_ARCHITECTURE_AUTHORITY.md) defines Governor → Portal → ICVS → MAX-CORE → products. [Institutional guidance](max-institute-command-plane.md) supplies policy context. This is a responsibility chain, not transitive access.

| Principal | Existing evidence | Decision rule for subsequent work |
|---|---|---|
| Founder | No verified mapping from Founder title or GitHub account to a staff subject | Record requested decisions with actor and scope; hold privileged effect until authority is verified. |
| Governor | Named staff role; lifecycle decisions Approve, Reject, Override | Require authenticated authorized actor, target and audit. Override needs a reason, cannot fabricate evidence or bypass permissions. Reverse by linked compensation. Repository merge authority is separate. |
| MAX-INSTITUTE | Institutional policy and research standards | Review shared semantics and conflicts. A UI or service login conveys no institutional mandate. |
| PORTAL-OS1 | Private staff orchestration and server enforcement | Retain opaque credentials and session-backed JWT checks, revocation and audit. Admin, Operator and Read Only do not inherit Governor rights. |
| BEEMAX | Intelligence and coordination | Propose actions with provenance; no model output constitutes approval. Preserve existing BEMAX routes pending terminology decision. |
| ICVS / assigned ICV | Policy, workflow controls, bounded execution | Recheck active registration, assignment, resource scope and evidence. No self-authorization or implied execution. |
| MAX-CORE | Technical interfaces and primitives | Own compatibility, not staff identity issuance, release decisions or live policy. |
| Project owners | Local application and data contracts | Retain local veto, implementation and release responsibility. Confirm named delegates per WP. Planetary admin/operator/observer do not map to Portal roles. |

Public catalog data is allowlisted. Customer cookies, orders, library and delivery grants stay in the customer realm; staff records, approvals, telemetry and audit stay internal. Keep restricted data and credentials out of shared manifests. Neither a matching email nor a common database establishes delegated rights.

## Outstanding decisions and holds

| ID | Decision / evidence required | Requested decision source | Hold until resolved |
|---|---|---|---|
| D01 | Map Founder, Governor, registrar and merge delegates to verified subjects and scopes; reconcile BEEMAX/BEMAX and ICV terminology. | Governor and Institute | No new privileged role, rename or delegated approval. |
| D02 | Ratify one canonical contract owner, policy path, version process and discovery-only meaning. | Institute and Governor | No parallel schema, runtime flag or publication. |
| D03 | Confirm effective main protections, required checks, release owner, Workers Builds vs Actions and reviewer settings. | Repository administrators and operations | No assumption of automatic enforcement or permission to merge. |
| D04 | Identify named DB custodians, applied migrations, restore evidence and writer ownership for 0012/0013. Confirm standalone vs embedded ICV receipt store. | Data, Portal, Marketplace and ICV owners | No shared schema change or cross-store receipt adoption. |
| D05 | Verify deployed staging sports destination, environment-specific providers, data boundaries, cron owner and namespace retention. | Operations and both app owners | No staging-to-production calls or schedule changes. |
| D06 | Establish Planetary fork vs upstream mandate, owner consent and bridge deployment evidence. | Fork owner and Institute | No synchronization, inherited roles or mandatory dependency. |
| D07 | Review PR #29 overlap and confirm project maintainers and planned module evidence. | Affected maintainers | Never treat an open revert or catalog entry as accepted work. |

## Source-of-truth policy for future packages

Use the named repository's verified default HEAD at assignment and record the delta from this snapshot. A work branch, PR, bundle, prior report, upstream fork parent or deployed artifact does not replace that baseline. If the default moves, preserve both SHAs, review intervening changes and rerun affected checks before authorization. Record a superseding baseline instead of rewriting historical facts. No cross-repository auto-sync.

Before implementation reserve one owner and one change record for each global contract ID and major version. Check open work and existing exports first. On overlapping ownership or semantics, stop the conflicting scope and obtain an Institute decision. Maintain one canonical schema and derived conforming bindings; consumers own adapters. Require explicit version negotiation and compatibility fixtures for changes. Keep local authorization authoritative. No automatic merge from a green check or Governor title.

```text
WP ID / accountable owner / contract ID and version:
Repository URL and ID / base branch / full base SHA / work branch:
Scope, exact paths and exclusions:
Dependencies, baseline reference and drift analysis:
Acceptance criteria and affected consumers:
Verification commands, environment, tested SHA, results and evidence links:
Outstanding decisions, rollback boundary and blockers:
Merge authorization: designated reviewer, scope, exact SHA, decision, time, evidence:
Release authorization and actual deployment receipt (separate, if applicable):
```

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a56cbc159b9fecac69835400019f1bfc96d51e1de4d31f007ac7ee01d04d463b -->

### WP-F02 handoff · MAX Portable Ecosystem Contracts (prepared only)

Current package record: [WP-F02 candidate decisions and change register](MAX-FOUNDATION-WP-F02-DECISIONS.md). The handoff below remains the historical WP-F01 snapshot.

<!-- /coderabbit-ai-generated:v1 -->

- **Target:** max-portal, `main` at the snapshot above subject to re-verification. Proposed work branch `foundation/wp-f02-portable-contracts` (not created). Requires accepted F01 and D02 before committing to canonical ownership. Record any PR #29 impact. Planetary is an optional independent consumer, not a write target.
- **Scope:** compare `max-core/contracts/index.ts` and existing gateway/routing/workflow contracts first. Propose a single neutral v1 schema under `contracts/ecosystem/v1/`, typed binding in `max-core/contracts/ecosystem.ts`, additive exports and `max-core/test/ecosystem.test.ts`. Cover stable node and component identity, capability descriptors, contract versions, evidence, correlation, errors and scope references. Preserve existing aliases and error shapes. No runtime policy, enrollment, storage, live integration or publication.
- **Acceptance:** existing imports and fixtures still pass; TS and language-neutral fixtures agree on valid and invalid manifests. Reject ambiguous aliases, unsupported major versions and required dependency cycles. Accept additive optional fields. A descriptor conveys zero authorization. Confirm independent consumers can validate fixtures without a running Portal.
- **Future verification only:** `npm run typecheck -w max-core`, `npm run build -w max-core`, `npm run test -w max-core`, `npx vitest run apps/worker/test/max-core-storage.test.ts`; retain all affected contract and repository gates. Attach evidence to the tested SHA and obtain named core maintainer and Institute review plus explicit repository merge authorization.

## Appendix · remote branch register

All advertised heads at observation. Only `main` is the verified default for each. No other head is designated an integration or release authority.

| Repository | Remote branch | SHA |
|---|---|---|
| max-portal | `coderabbit/build-max-sports-mvp/b8fb6ad4` | `8c0882de08c5abf79b17498071a34bcac8aaaf7a` |
| max-portal | `coderabbit/check-task-branch-updates/bcb36158` | `58a986631779d9526fa49537b2b6cee3e0943533` |
| max-portal | `coderabbit/chess-spatial-hud-integration/b6c41fec` | `443c09084a556751c09c44bfcbd2fe515b3f7de6` |
| max-portal | `coderabbit/governor-owner-uploads/f423323d` | `9bd84953314a1385aabfca4b120c4182f068389b` |
| max-portal | `coderabbit/icv-continuity-evaluation-baselines/59645e13` | `f33a809151495b437f1c3c596d8d12c60b2ba44b` |
| max-portal | `coderabbit/marketplace-page/8082994d` | `35bd29c092abbb0f75ec0a8d9fd8650b4603f60b` |
| max-portal | `coderabbit/max-architecture-audit/4f213d0b` | `fa8467cb72bb0d66a6105710d968776df3bbf081` |
| max-portal | `coderabbit/max-cognitive-001-assessment/0406cf8b` | `234ef8e5e0e0e948d5409d86bfd4c69d6d779011` |
| max-portal | `coderabbit/max-sports-repository-audit/4552b5cc` | `f456ec4beb0abda24a64e5f74ec8032771baf6ff` |
| max-portal | `coderabbit/modular-beemax-configs/17509167` | `119def3c2ec88cd6b2b7a22d5e997961d1088a1a` |
| max-portal | `coderabbit/multi-game-identity-intelligence/fbb6a84a` | `863af8ea648c61bb07d4dcb29081f93a74bd6275` |
| max-portal | `coderabbit/p3-icv-coordination-recovery/52ea7d6a` | `7055a7433bbc9d234e2364c1db091ae2e7f2881e` |
| max-portal | `coderabbit/p4-closure-p5-readiness/5a3c0fec` | `7a15b18acc9b3137b81965e05b37382e4aa63a51` |
| max-portal | `coderabbit/p4-pr-review-reconciliation/645da41a` | `b76c1d2474d6f32eb6c5e38651a099b5cc7786fd` |
| max-portal | `coderabbit/phase-2-acceptance-verification/6764de0a` | `43612186944bf4475901b3b80b85197fd8e695a5` |
| max-portal | `coderabbit/phase-two-evidence-reconciliation/4e429a43` | `04220c19f13544ccc2cbc1f59e20bb22b30e1f42` |
| max-portal | `coderabbit/portal-os1-bemax-design-consolidation/f7f82021` | `9632f8cb9336351d064d2d5d861e3d60321757a4` |
| max-portal | `coderabbit/portal-os1-integrated-shell/46234f31` | `2120ff916b427e184c26d5a372ba383069e24993` |
| max-portal | `coderabbit/research-assignment-reconciliation/fb3c7295` | `15812492493f77ddcd2d1cb238f8563ab8055f82` |
| max-portal | `coderabbit/sports-intelligence-dual-track/87d26ef4` | `9b594b6100b50603417ad92ebd972cab41408ac9` |
| max-portal | `coderabbit/sports-slate-readiness/4bf422ee` | `bb75929e25f36aa5644e48e3c99b0c8c6ce6cc76` |
| max-portal | `coderabbit/temporary-cron-pause-pr/42e2a64f` | `512c0360ff1416af0b3f0b0b5098beab470335f6` |
| max-portal | `copilot/marketplace-staging2-deployment` | `030c7126cee4b8c852d918e4dea6e5b380e657a1` |
| max-portal | `copilot/marketplace-workers-staging` | `356d838339538b4fdfb0a8bc25a1dd78d9747d29` |
| max-portal | `feature/max-cognitive-002-memory-provenance` | `40aa56566e322d3a32a7c182b5d510c2e25a27f2` |
| max-portal | `feature/max-cognitive-005-evidence-aware-reasoning` | `0727f3dd74c2589ff6cc628a35651d7de35b0fd9` |
| max-portal | `main` | `b47da4b53a4d063d9aceb55e50d6615e2f61fcc1` |
| max-portal | `revert-28-coderabbit/max-cognitive-001-assessment/0406cf8b` | `76c0af4a078c3ea318150e8c779f49f7bbbdd990` |
| plnanetary-max | `main` | `ed19a0654ef474778a315d95a2d603e45b1a7088` |
