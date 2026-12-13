<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:78e0a6db39ce3d61aa3d2d691adfc3fa248bdffa8062a9b0892e643abd170219 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:bc3a29bea9a3e51240325e899eb018e1a10d2e77c00488c0ed40acfe55b2c44e -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5a9380bb86e0fa9eb312821414a66f96b4639c8a210d767857ec1081d2ade5f9 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3cb0861edd066d891203f1af46e7a2b5a6ff94e2bf69cea5d1be0ceef45bb7ab -->

# MAX-COGNITIVE-005 · P4 evidence-aware BE-MAX

## ACC-005 · Formal decision: BLOCKED · December 13, 2026

Verified `main` `bc8571ba9a157b0f22030acd225016b7b0950cb8` equals [PR #41](https://github.com/jurreaumax1354/max-portal/pull/41) merge, head `ff7c0756e2a35448f4a23b75c5630964e92f3fee`. Reviewed ACC-001, ACC-002 and ACC-004 against the same tree. Engineering checks below are carried forward from ACC-004. The GitHub review timeline, collaborators, run/job metadata and three preview dashboards were rechecked. **No human appointment, approval or authorized exception is recorded.** The authority requests are prepared, not delivered or decided. Existing audit sections remain historical.

### Residual risk and exception register

Each row names its source revision. #38 head `95fbc63ed6fc4b0c4df1e98398357ff858d25e57`; #39 head `0727f3dd74c2589ff6cc628a35651d7de35b0fd9`, merge `6e95e2c6df78b7f9e715ffc8d7289132a0dd819c`. #41 head and merge as above. Resolved rows apply only to the stated checks.

| Issue | Category | Evidence | Owner | Risk | Required decision | Status |
|---|---|---|---|---|---|---|
| E1 Scope, window, numeric dissent and equivalence | Engineering | #41 merge ACC-004 4/4 isolated; parent 4 failures | BE-MAX owner | Regression outside supported grammar | Retain probes and bounded claims | Resolved |
| E2 Local safeguards | Engineering | #41 merge 579/579 incl. 19 focused; MAX-CORE 66/66; builds, RBAC and typechecks | Verification lead | Local evidence cannot prove service behavior | Preserve denominators and independent challenge | Resolved |
| H1 Successful checks | Hosted | #41 head 10 passes, four conditional skips; merge 10 passes incl. Workers 150940165625, 150940594292, 150940428217; one conditional skip | CI owner | False equivalence across refs | Credit only executed operations | Resolved |
| H2 #38 Workers | Hosted | #38 head 150901408884, 150901857332, 150901640952 | Cloudflare owner | Unknown failure stages | Supply logs or refer distinct exceptions | Open |
| H3 #39 Workers | Hosted | #39 head 150923411162, 150923180153, 150923660017 | Cloudflare owner | Unknown failures despite later builds | Diagnose per build or seek explicit disposition | Open |
| H4 #39 automatic runs | Hosted | #39 head 49064331370, 49064331224, 49064331225, 49064331207, 49064331355, 49064331212, 49064328019, 49064328009; zero jobs, archives 404 | Actions administrator | Unproven scheduling and permissions | Recover event evidence; reconcile six manual successes without replacing history | Open |
| H5 #41 previews | Hosted | #41 head marketplace 150937953509, staging2 150938441619, max-portal 150938209516; sign-in required | Cloudflare owner | Preview-only problem could persist | Compare UUID transcripts separately or document undetermined and refer to authority | Open |
| H6 Staging | Hosted | #39 and #41 merges 150927648840 and 150940025653: D1 error 7403 | Staging account and service owners | Binding or grant mismatch | Verify account, target and authority; distinguish cause from symptom | Open |
| G1 Production | Governance | #39 and #41 merges 150928665712 and 150940831120: approval SHA mismatch | Production release authority | Release without authorization | Keep gate; classify release-only scope or require remediation | Open |
| R1 Independent review | Review | #41 zero submitted reviews, only author listed; 150937842960 cancelled on closure | Governor then independent human | Unchallenged assumptions and synthetic labels | Designate, arrange access, obtain signed SHA-specific findings and disposition | Open |
| G2 Final decision | Governance | H2–H6, G1, R1; no authorized waivers | Governor with competent service authorities | Premature acceptance | Reconcile every open item, including adverse reviewer findings | Open |

**ACCEPTED** requires preserved engineering evidence, completed independent human review and explicit closure or authorized residual disposition of every applicable hosted and governance item. **BLOCKED** otherwise. No administrative default, silence, successful later run or automated review substitutes. For every decision attach actor, delegated authority, UTC date, evidence reference, affected SHA and IDs, disposition and rationale. Exceptions also require compensating evidence, scope, expiry and reopening trigger. Record an undetermined diagnosis as open unless separately authorized. Do not grant release authority through this record. P5 preparation may proceed; implementation requires P4 acceptance and the [P5 decisions](MAX-COGNITIVE-006-DECISIONS.md).


<!-- /coderabbit-ai-generated:v1 -->

## ACC-004 · December 13, 2026 · Formal P4 decision: BLOCKED

[PR #41](https://github.com/jurreaumax1354/max-portal/pull/41) merged at 05:02:31 UTC. Current fetched `main` and merge: `bc8571ba9a157b0f22030acd225016b7b0950cb8`. Parents in order: `6e95e2c6df78b7f9e715ffc8d7289132a0dd819c`, `ff7c0756e2a35448f4a23b75c5630964e92f3fee`. The second parent and `2d751a1` are ancestors. Merge and corrective head share tree `692d61dfc4f19e596611af05da40465b9213422f`. No later change supersedes the correction at this snapshot. First-parent binary diff: five files (+214/−31), SHA-256 `9a15f3b6df60a5fc40721596c4590e94a4cafb877ada068307cbb9bf605fee3a` as documented.

**Post-merge verification on that main SHA:** four isolated probes passed (shared conversation, 201 unlabelled rows, year punctuation and equivalent values). Full Vitest 579/579 across 94 files, including 19/19 BE-MAX evidence tests and P1 provenance, P2 ICV and P3 owner review, duplicate prevention, receipt recovery, lease and revocation tests. MAX-CORE 66/66 separately. Workspace and Worker typechecks, Pages and Marketplace production builds, OpenAPI lint (15 warnings, zero errors), RBAC rules and runtime validation passed. These counts overlap; do not add them.

The frozen 42-record, 32-query synthetic evaluation returned 25/25 precision, 25/27 recall, 14/14 attributed claims, 0/14 unsupported, 17/17 required abstentions, one unnecessary abstention, 0/25 cross-owner selections and 64/64 consistent repeats. The ACC-002 adversarial tests also passed, including window sizes 0, 1, 200, 201 and 512. These cases do not demonstrate general semantic equivalence, independent factual correctness or production reliability.

**Hosted:** [18 PR checks](https://github.com/jurreaumax1354/max-portal/pull/41/checks): 10 passed, four deployments skipped by ref/event, three previews failed (marketplace `150937953509`, staging2 `150938441619`, max-portal `150938209516`), CodeRabbit `150937842960` cancelled after closure. Empty annotations and sign-in barriers leave the preview causes undetermined. [Main checks](https://github.com/jurreaumax1354/max-portal/commit/bc8571ba9a157b0f22030acd225016b7b0950cb8/checks): 10 passed including three distinct Workers builds, one manual-only catalog job skipped, staging `150940025653` failed applying D1 migrations (7403), production `150940831120` stopped at the approval SHA gate. Later successes do not establish preview equivalence. Cloudflare account authority must supply transcripts or obtain authorized exceptions and separately resolve staging access. Actions administration must reconcile #39's eight zero-job failures. Release authority owns any future SHA decision. Earlier #38/#39 failures remain open; no exceptions evidenced.

## Governor decision request · Independent human review outstanding

Please designate a qualified reviewer other than the implementation author, arrange repository access and have them review `bc8571ba9a157b0f22030acd225016b7b0950cb8` against `6e95e2c6df78b7f9e715ffc8d7289132a0dd819c`. GitHub lists only `jurreaumax1354` as a collaborator; that account authored and merged [PR #41](https://github.com/jurreaumax1354/max-portal/pull/41). There are zero submitted reviews, zero inline comments and no pending reviewer request. The CodeRabbit check was cancelled after closure. Neither the bot walkthrough nor the merge supplies independent approval.

Review the complete five-file diff, rerun the isolated probes and examine project ownership, conflicting labels, stale links, ordering before the 200-row limit, year/project qualifiers, decimal comparison, exact source quotation and attribution, justified and unnecessary abstention, P1–P3 regressions and synthetic limits. Record identity, independence, reviewed SHA, reproduction results, findings, requested changes and disposition. **Reviewer: unassigned. Reviewed SHA, findings, requests and decision: not supplied.**

All branch-specific evidence is identified by immutable commits, runs and preserved artifacts. No further feature-branch work is required. The remote branch remains present; deletion is outside this task's permissions. Earlier sections below are historical snapshots.

<!-- /coderabbit-ai-generated:v1 -->

## ACC-002 · Corrective verification · December 13, 2026

**Local fixes verified; P4 acceptance blocked.** Implementation `2d751a12bb274bfc9f504395f8e2ef6fc4005bf4` is based on PR #39 merge `6e95e2c6df78b7f9e715ffc8d7289132a0dd819c`. The follow-up still requires publication, hosted verification, independent human review, merge and disposition of earlier hosted failures. ACC-001 below describes the original merge.

`2033535` allowed an unlabelled memory through a conversation link. The earlier scope patch was prepared locally against `0727f3d`; task branch permissions prevented pushing to #39. Its six commits ended at that head. No evidence shows a subsequent revert or a reviewer rejecting the patch. The corrected D1 query checks owner, explicit project metadata, consistent legacy label and applicable conversation link before ordering by creation time and ID. An unlinked owner conversation remains readable in owner scope. An oversized eligible set still fails closed at 201. Project review, ICV, receipt and correction guards remain in place.

Complete canonical quotations now have a separate comparison value. Supported separators include colon, is, was, equals, costs and numeric total(s). Whitespace, terminal punctuation and leading decimal amount formatting are normalized for comparison only. Year and project suffixes remain in the subject. Original content and message IDs drive citations. This bounded grammar does not establish general semantic equivalence, interpret arbitrary locale formats, convert units or verify real-world facts.

All four unchanged ACC-001 probes failed separately on the merge and passed separately on the correction. Use a fresh Vitest process per probe: the two budget examples intentionally need different database states. A combined preliminary run retained the contradictory statement and failed the equivalence case. The permanent suite uses distinct subjects and cleans up the overflow fixture. Focused suite: 19/19.

### New adversarial slice (separate from the frozen comparison)

Nine queries in the adversarial claims test yielded six correct citations across five answerable queries. Claim-ID precision 6/6, recall 6/6, original quotation and turn attribution 6/6, required abstentions 4/4, unnecessary abstentions 0/5, identical repeats 9/9. Two conflicts, missing evidence and expiry required abstention. Correction and supersession retired both originals. Window test: 5/5 datasets (0, 1, 200, 201, 512 unlabelled rows) retained the labelled receipt; 10/10 negative reads excluded the other project and other owner. Both projects also rejected conflicting metadata and stale links. These are synthetic, developer-labelled cases, not independent evaluation.

### Hosted and human gates

All six historical Workers Builds links still require Cloudflare sign-in. The account owner must supply authenticated transcripts or authorized exceptions. The Actions administrator must resolve the eight zero-job failures (archives HTTP 404); six manual successes do not replace them. Staging account authority must address 7403 separately from the production release owner's SHA gate. No waiver is recorded. The Governor must identify an eligible independent reviewer: GitHub lists only the previous author. No human disposition is recorded.

<!-- /coderabbit-ai-generated:v1 -->

## ACC-001 · December 13, 2026 · P4 acceptance blocked

[PR #39](https://github.com/jurreaumax1354/max-portal/pull/39) merged at 04:16:01 UTC. The merge and observed remote main were `6e95e2c6df78b7f9e715ffc8d7289132a0dd819c`. The six commits from `95fbc63ed6fc4b0c4df1e98398357ff858d25e57` through `0727f3dd74c2589ff6cc628a35651d7de35b0fd9` produced the exact first-parent diff against `184c7ef587dde94c01abad1dd9afe00c5d49babf` (five files, +211/−16). The bundle and intervening #40 documentation are inherited, outside the diff.

**Passed on the merge:** 134/134 checked-in tests across 15 files, including 16/16 focused evidence tests, synthetic evaluation and P3 owner review, duplicate prevention, receipt recovery, lease and revocation cases. The 42-record, 32-query fixture returned 25/25 relevant selections out of 27 relevant items, 14/14 attributed claims, 0/14 unsupported, 17/17 required abstentions, one unnecessary abstention, 0/25 cross-owner selections and 64/64 consistent repeats. These synthetic results establish neither independent factual accuracy nor production performance.

**Failed in four additional local probes** (outside the checked-in counts):

- `2033535` admits unlabelled memories by conversation link, contrary to the explicit metadata rule below. The same memory appeared in both linked projects of one owner. The single-project inclusion test does not enforce the original contract. The proposed scope patch is absent.
- 201 unlabelled linked rows exhausted the 200-row project window. Preserve the completeness guard when restoring scope.
- [Different amounts for 2026](https://github.com/jurreaumax1354/max-portal/pull/39#discussion_r4902245887) returned verified when one statement ended in a period. [Equivalent amounts](https://github.com/jurreaumax1354/max-portal/pull/39#discussion_r4902245896) using `:` versus `is` caused false conflict and abstention. Correct comparison without altering source quotations. Semantic contradiction detection remains limited.

**Hosted evidence:** Workers Builds failed on both #38 and #39. In order marketplace, marketplace-worker-staging2, max-portal: #38 `150901408884`, `150901857332`, `150901640952`; #39 `150923411162`, `150923180153`, `150923660017`. No annotations or accessible build transcripts; phases and causes unresolved. Later merge builds passed on another revision. Eight automatic Actions runs on the #39 head failed with zero jobs; six manual workflows passed with deployment jobs skipped. Merge staging failed during D1 migration (7403); production stopped at the release SHA gate. No exception recorded.

**Review:** CodeRabbit check `150923060923` completed successfully. Its first review’s long subject and numeric identifier findings have regression coverage in `fc88762` and `0727f3d`. Its final two inline findings and project window finding reproduce above. Both reviews were bot comments. The author merged; no independent human disposition is recorded. Require fixes, regression reruns, CI reconciliation and independent review before acceptance. P5 stays gated. The original local record follows.

## Historical verification baseline

<!-- /coderabbit-ai-generated:v1 -->

December 13, 2026 · [Discovery](MAX-COGNITIVE-005-ASSESSMENT.md) · [Maturity matrix](MAX-COGNITIVE-001-CAPABILITY-MATURITY-MATRIX.md) · [Roadmap](MAX-COGNITIVE-001-DEVELOPMENT-ROADMAP.md) · [P5 preparation](MAX-COGNITIVE-006-PREPARATION.md)

**Local verification only.** Initial main `1d381231df84e9ad50a65fcf57e5dfce25499c23` contains P3 #37 and matches the implementation tree at `7055a7433bbc9d234e2364c1db091ae2e7f2881e`. Its diff contains the owner-review and duplicate-operation guards. A distinct follow-up commit could not be confirmed. Main advanced during development; fast-forwarded `feature/max-cognitive-005-evidence-aware-reasoning` to `c1694b65b0fc05d09183278f2be7b01852fa40f2` (#36 sports readiness) before final checks. Historical P1 failures and missing independent review remain open. P2/P3 hosted checks and independent disposition are unverified. P4 review was disabled in this task; no independent sign-off or hosted CI result.

## Contract and examples

Use `Evidence: meeting venue`, `Evidence[project:ID]: research` or `Evidence[game:ID]: projection` in the HUD. The existing authenticated `POST /api/bemax/chat` accepts an owned `conversationId`, `message`, `evidence: true` and optionally one of `projectId` or `gameId`. No web search, provider generation, tool dispatch for writes, consolidation, project progression or saved transcript for this mode. Session and role are checked again before release. The HUD shows matched and excluded IDs and reasons. Response fields include `status`, `abstained`, `attribution`, `evidence`, `excluded` and `response`. A zero compatibility confidence score is not a truth estimate.

- **Verified** means a quotation is traceable to the owner's P1 message and assistant creation receipt, or to P3 owner-approved, correlated research with P2 citations and content hashes. Replies identify the source and preserve reported low confidence. This establishes what was recorded, not that an external proposition is true. Review IDs, steps, workflows, assignments, ICVs, project and result IDs are returned where applicable.
- **Unverified** covers records without proof. **Candidate** covers assessments, inferences and hypotheses including approved drafts and completed MAX-SIM scenarios. **Historical** includes expired, corrected and superseded material. No claim is emitted from these states. Existing graph `corrects` and `supersedes` edges point from replacement to original. Metadata supports those keys plus `supersededBy`, `subject`, `observedAt`, `expiresAt`, `kind` and `status`. Timestamps require a timezone. The original remains available to authorized archive readers.
- **Conflicting** records disagree within a normalized subject. Check all matches and peers before applying the limit. **Insufficient** means no eligible match. **Unavailable** covers inaccessible scope, incomplete windows, invalid dates or broken references. No claim for unresolved conflict, incomplete selection or inaccessible records. Unauthorized projects do not disclose IDs. Project reads require the Governor owner and reuse P3 guards. Pending or rejected work cannot establish evidence. Game reads use the existing staff-visible scenario scope only.
- Ordinary chat uses current personal memory with conflicts and candidates withheld; on a failed snapshot it proceeds without memory. Its provider instructions are advisory. Deterministic abstention applies to explicit evidence mode. Literal archive search and lookup retain their existing semantics. Neither historical conversation text nor model output is a verification receipt.

## Reproducible synthetic comparison

Run `npm ci` then `npx vitest run tests/integration/bemax-evidence-evaluation.spec.ts --silent=false --reporter=verbose`. Locked Node environment: Node 24.21.0, Vitest 5.0.5, isolated Workers/D1 through 0052. Frozen labels in `tests/integration/bemax-evidence-corpus.ts` are separate from development fixtures in `apps/worker/test/bemax-evidence.test.ts` and the project integration. Same 42 artificial records, 32 questions, two owners, three projects, evaluation time April 1, 2025 UTC, three passes per arm at limit 3. The earlier 10/8 exploratory fixture is excluded. No customer data or hosted model. Labels were prepared with the implementation, not independently adjudicated or blinded.

Baseline is the original owner-filtered literal D1 search plus a deterministic first-hit quotation proxy. P4 uses the scoped D1 reader and extractive answer. This compares retrieval policies and their claim rules, not generated answers. Each question has current relevant IDs and zero or one permitted claim ID. First pass counts quality; later passes compare serialized results. Local times from the final complete suite include retrieval and selection, exclude seeding and assertions, and vary with scheduling and clock resolution.

| Measure | Literal proxy | P4 |
| --- | ---: | ---: |
| Micro precision at 3 | 21/36 (58.3%) | 25/25 (100%) |
| Micro recall at 3 | 21/27 (77.8%) | 25/27 (92.6%) |
| Unsupported claims / emitted | 17/24 (70.8%) | 0/14 (0%) |
| Correct abstention / required | 3/17 (17.6%) | 17/17 (100%) |
| Unnecessary abstention / answerable | 5/15 (33.3%) | 1/15 (6.7%) |
| Recognized disagreement and withheld claim | 0/3 | 3/3 |
| Correction / supersession exact set and claim | 0/5 | 5/5 |
| Freshness exact set and claim | 1/4 | 4/4 |
| Queries without out-of-project hits, including empty sets | 27/32 | 32/32 |
| Other-owner hits / returned | 0/36 | 0/25 |
| Attributable quotation / claims | 23/24 | 14/14 |
| Identical repeat outcomes | 64/64 | 64/64 |
| p50 / p95 ms, 96 samples each | 1 / 3 | 2 / 4 |

Attribution checks quote text and a seeded source for the literal proxy; P4 must also return matching message and conversation IDs. Attribution alone does not establish relevance or support. P4 missed “How much can we spend on repairs?” and returned three of four conflicting route records; it detected the conflict before truncation. Production uses 12 selected records. These small synthetic results do not estimate real-world competence or production latency.

## Local checks and overlap

- `npx vitest run --silent=false`: **565 passed in 94 files**. Includes the single benchmark test, five evidence development cases and six MAX-LAYER cases. The 19-test focused rerun (including eight gateway tests) overlaps. Initial 563/565 exposed a bad project join and a legacy Knowledge search regression; corrected both without changing existing assertions. Reused 66 MAX-CORE checks in 14 files from P3 on unchanged inputs, separate from 565.
- `CI= PLAYWRIGHT_SHARED_CDP="$(coderabbit-agent-browser get cdp-url)" npm run test:e2e`: 33/34 initially. Corrected the new test's relative URL for shared cloud Chromium; `-- tests/playwright/bemax-hud.spec.ts` passed 4/4 including three repeats. **34 unique passing cases across runs**, local Worker and Pages. HUD test mocks the response; Worker tests exercise D1.
- `npm run typecheck` passed; after adding the confidence indicator, narrowed its type and repeated `npm run typecheck -w @portal/worker` successfully. `NODE_ENV=production npm run build` passed for Pages and Marketplace with chunk warnings. `npx wrangler deploy --dry-run` and `--config wrangler.research-source.toml` passed. Prior unchanged schema lint/rules/runtime results are recorded in [P3](MAX-COGNITIVE-004-VERIFICATION.md).
- Existing project orchestration, ICV gateway and factory recovery suites cover owner isolation, approval, duplicate calls, receipt replay, late responses, revoked sessions, expired leases and compensation. MAX-LAYER tests additionally withhold unreviewed work, reject a second Governor and a mismatched parent reviewer, and check read-only call counts. No historical incident retry, remote migration, deployment, paid inference, schedule or promotion.

## Residual risks and decisions

| Owner | Decision / remaining risk |
| --- | --- |
| Governor and reviewers | Obtain independent labels, review and CI records. Approve retention, corrections and any future derived uses. Keep historical MAX-LAYER unresolved until the six P3 operation, effect, duplication, authority, ownership and closure facts are established. |
| BE-MAX | Token aliases and subject equality miss free-form paraphrases and cross-subject contradictions and may overflag formatting differences. No semantic entailment or general fact checking. Measure larger scopes before changing the fail-closed 200-memory and eight-step bounds. |
| Project and research owners | Require explicit project metadata and matching conversation links when present. Unlabelled memories in linked threads are omitted; multi-project attribution needs a durable turn binding. Define broader freshness, retirement and source authenticity policy. No universal age limit is assumed where research policy has none. |
| MAX-SIM and MAX-CORE | Establish signed producer, user scope, freshness and identity mapping before broader reuse. No global memory federation. |
| Release owner | Publish only the dedicated P4 branch against current main, request CodeRabbit and independent review, and reconcile any later P3 follow-up. Local results cannot close hosted gates. |
