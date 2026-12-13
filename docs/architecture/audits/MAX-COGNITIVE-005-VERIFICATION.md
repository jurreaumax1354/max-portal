<!-- coderabbit-ai-generated:v1 -->

# MAX-COGNITIVE-005 · P4 evidence-aware BE-MAX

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
