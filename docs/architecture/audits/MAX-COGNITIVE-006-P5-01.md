<!-- coderabbit-ai-generated:v1 -->

# P5-01 · Baseline and control implementation specification

**Ready for technical review; execution gated.** Freeze a control and establish identity and evidence reproducibility only. Query treatment, learned effects and model benchmark evaluation belong to subsequent packages. This packet is based on DUAL-001 `02343a6834a6cdb1ed37d3e882882fc17a4a0a30` and remote main `7e12f341e9a4e1d5361a56ef8bbbc56e1a69fbf5`. P4 regression evidence was obtained on `bc8571ba9a157b0f22030acd225016b7b0950cb8`; the intervening MAX-CHESS change does not establish a fresh P4 acceptance or approve a future control.

[Preparation index](MAX-COGNITIVE-006-PREPARATION.md) · [Governor dossier](MAX-COGNITIVE-006-DECISIONS.md) · [Roadmap](MAX-COGNITIVE-006-ROADMAP.md)

## Nomination and required authority

**One technical nominee: `research-icv`.** It is declared in `registries/icvs/index.json`; research runtime and project orchestration fixtures exercise its registration, assignment and owner-filtered continuity. Source declaration and fixture activation are evidence of testability only. Recheck registration status, availability, resolved capability, executor fingerprint and assignment owner at a separately authorised freeze. A requested model name alone is insufficient to identify an executor.

**Authorised project: pending.** No project ID, owner or purpose grant is evidenced. Require a single project bound to this ICV, a named owner, an explicit learning/evaluation purpose, permitted source manifest, time window, expiry and signed Governor and owner references. Stop on conflicting labels, revocation, multiple owners or an unavailable registration. The proposed isolated test scope is a single newly seeded synthetic research project with one synthetic Governor and the existing research ICV fixture; other projects or owners may exist solely as negative controls. It grants no operational access. Do not name an existing project as approved from source or history.

## Paths and reuse

| Layer | Repository path and interface | Use |
|---|---|---|
| P1 | `apps/worker/src/bemax/conversation/turn.ts` ChatTurn.replay | Verify exact turn and durable source references against isolated fixtures. |
| P2 | `apps/worker/src/icvs/capability-resolver.ts`, `apps/worker/src/icvs/continuity.ts` individualReport, `apps/worker/src/icvs/evaluation.ts` evaluate | Read one eligible ICV with an ordered from/split/until window and original Governor identity. Truncation removes the baseline; do not treat the first 50 rows as complete. Report is owner scoped, so explicitly partition by project before deriving metrics; do not reuse owner-wide aggregate fields for a project. |
| P3 | `apps/worker/src/project-evidence.ts` approvedEvidence, completedReceipt, operationHash; `apps/worker/src/project-orchestration.ts` | Reuse evidence predicates and inspect local receipts. Do not call live processProject or recoverProjects. |
| P4 | `apps/worker/src/bemax/evidence/read.ts` readEvidence; `apps/worker/src/bemax/retrieval/d1-repository.ts` evidence; `apps/worker/src/bemax/evidence/qualification.ts` selectFindings; `apps/worker/src/bemax/reasoning/evidence-answer.ts` evidenceAnswer | Freeze current project qualification, citation order, abstention and contradiction policy in the control. |
| Foundations | `max-core/provenance/ProvenanceRecorder.ts`, `max-core/runtime/recovery/RecoveryPolicy.ts`, `max-core/simulation/engine.ts` | Replay offline events and verify parent/current state. A host snapshot is not a substitute for D1 receipts or effective behavior. |
| Governance and evaluation | `apps/worker/src/access.ts`, `apps/worker/src/governance/approvals.ts`, `apps/worker/src/governance/learning-gate.ts`, `services/beemax-model/eval/icv_bench.py` | Verify owner authority and bind independent review evidence; no promotion calls. Preserve existing P5 exit benchmark for later authorised use. |

## Implementation sequence and evidence

1. Verify signed P4 acceptance, all D1–D10 dispositions and separate implementation authority. Record accepted control SHA, project and owner grant, ICV registration and executor digest, policy and revocation epoch, custodian and evaluator. Use the then-current approved SHA; this review packet does not choose it.
2. In a disposable checkout with local D1 and synthetic credentials, pin code tree, lockfile, Node and Vitest versions, fixture/migration configuration hashes, windows, UTC clock, seed, locale, ordering, budget and output allowlist. Build a canonical sorted-key JSON manifest. Experiment ID is SHA-256 of the UTF-8 manifest, with timestamps that change on retry excluded and audit timestamps in a separate receipt. Sort only unordered sets; preserve ordered citations. A different input, epoch, project or budget creates a different ID. Capture only approved fields. No secrets or raw payload dumps.
3. Define proposed resource limits: one local worker, one writer, one nominated owner/project/ICV, one read batch per replay and no network or external effects. Record explicit approved numeric ceilings for assignments, time, memory and output bytes before execution, with assignment cap never above 50 and no bypass of the P4 200-record window. If fixture results exceed an approved ceiling, fail closed. No shared or durable data retention without D3/D4 terms.
4. Run the **unchanged control twice** in fresh local processes against the identical fixture, authorized snapshot and time; no candidate applied. Compare ordered eligible IDs, assignments, exact citations, statuses, nulls, denominators and exclusions. Hash outputs and record config, case IDs, skips, errors, attempted/eligible/adjudicated counts, process exit, receipt links and comparison verdict. Use a separately controlled evaluation partition and independent reviewer; keep known P4 cases as regressions. No claim of improved reasoning, independent factual validation or production performance from these runs.
5. Add the test-only harness and cases under `tests/integration/` using the existing `tests/integration/individual-report.ts` helper and suites below. Write only to approved disposable storage. Publish a final receipt only after verifying scope, manifest and output digests; use temporary staging and atomic local publication. Same ID and payload retries return the matching receipt; changed scope or payload cannot reuse it. Missing or inconsistent receipt quarantines output. No dispatcher, live project mutation or remote retry.
6. Restore the clean parent snapshot under current permissions and replay fixed control inputs. Require parity of scope, citations, abstentions, ordering and allowed effects. A changed grant yields a separately hashed clean reference that excludes withdrawn data. Preserve only the permitted audit receipt; discard descendants as required. Stop and quarantine if lineage, authority or reversal cannot be verified.

## Future verification and acceptance

- Identity and control: `npx vitest run apps/worker/test/icv-foundation.test.ts tests/icv/lifecycle.spec.ts tests/integration/research-runtime.spec.ts tests/integration/project-orchestration.spec.ts`. Require identical control signatures twice, zero unauthorized results, no duplicate sample growth, correct denominator and null handling. Reject unknown executor, expired session, mismatched project and 51-row overflow before counting.
- Provenance and selection: `npx vitest run apps/worker/test/bemax-evidence.test.ts apps/worker/test/bemax-conversation-isolation.test.ts tests/integration/bemax-evidence-evaluation.spec.ts`. Run missing/superseded/revoked receipt and mixed-scope cases, stable citation order and cutoffs. Keep existing P4 expectations. Synthetic outcomes are regression evidence.
- Recovery: `npx vitest run tests/integration/factory-recovery.spec.ts tests/integration/project-factory-handoff.spec.ts tests/integration/project-icv-gateway.spec.ts` and `npm run test -w max-core`. In the proposed harness inject interruption before publish, interruption after publish before acknowledgement, duplicate invocation, different payload under prior ID, stale epoch, corrupted parent and revocation during restore. Assert at most one committed receipt, no external calls, stable prior behaviour on clean restore and zero reappearance of withdrawn records. Incomplete receipt or missing parent must not restore or run automatically.
- Confirm `npm run typecheck` and `git diff --check` after implementation. Independent reviewer signs the exact manifest, recomputes hashes, verifies tests and bounds and records fail/pass/inconclusive. The new challenge cases do not exist until implemented; these commands have not been run for this proposal.

**Approval dependencies:** D1/D2/D9/D10 scope and use; D3/D4 retention and withdrawal; D5/D6 independent evaluation and thresholds; D7 explicit model exclusion; D8 operator and restoration. All remain open. At authorisation, bind decisions, accepted P4 evidence and the test manifest to one revision. Stop if source visibility, budget, expected ordering or authority changes.

**Disabled:** candidate activation, learned query change, persistent model update, collective propagation, cross-project reuse, deployment, remote migration, hosted inference, scheduling and autonomous learning. No schema, API, migration or permission extension is required for the proposed local fixture comparison. Any future need to persist receipts, widen access, add an API, modify schemas or use external execution requires a separate proposal and approval. No implementation or experiment was executed here.

## Dataset and improvement evidence

The initial dataset may contain only approved local synthetic cases: the nominated ICV registration, one explicitly scoped project, versioned assignment and original turn fixtures, owner review and matching receipts. Keep isolated denial fixtures out of positive counts. Preserve input digests and an exclusion ledger. Reject real data, disputed claims, expired records and unverified excerpts. Store only manifest and allowed receipts under approved retention terms. Include caches and failed-run outputs in disposal. Withhold all independent labels from the harness author until the predictions and analysis plan are frozen.

Record per-arm attempted tasks, eligible tasks, independently adjudicated tasks, failed and missing outputs, runtime and output bytes. For correctness use adjudicated eligible cases as denominator and report adjudication coverage separately; for citation precision use emitted citations, for recall use required citations. For required abstention use cases requiring it, and for unnecessary abstention use answerable cases. A zero denominator is unavailable. Freeze the pairing, independent task families, metric definitions, scoring rules and minimum gains before a later candidate. A reproducible control alone cannot demonstrate improvement: require an authorised comparison on unseen cases against these same facts and budgets, measured gain with uncertainty on the approved primary metric, regression margins in each slice, and replicated cold-reload behavior. Reviewer signs the conclusion and scope; no candidate is part of P5-01.

## Risk and rollback register

| Risk | Detection and stop | Recovery evidence |
|---|---|---|
| Ambiguous project or executor | Missing grant, wrong partition, unknown version or truncated report | Halt before receipt; require original authority and a clean fixture re-freeze |
| Contaminated comparison | Changed fixture, toolchain, policy, seed, thresholds or exposed holdout | Invalidate both runs; verify hashes and obtain clean holdout custody before retry |
| Interrupted or duplicate run | Missing completion receipt, conflicting digest or stale generation | Quarantine incomplete outputs and replay only a matching receipt; prove one completion |
| Withdrawal or expiry | Revocation arrives before publish or during restore | Reject late output; restore under current policy; prove negative read and no resurrection |
| Retention or resource breach | Output allowlist or approved ceiling exceeded | Stop worker, isolate artifacts, verify required disposal and escalate to custodian |

## Implementation authorisation checklist

- [ ] Record signed P4 acceptance and disposition of remaining historic failures and independent review.
- [ ] Bind all D1–D10 decisions and exclusions to the proposal, authorised project, owner and nominated ICV.
- [ ] Name the independent evaluator, holdout custodian, rollback operator and evidence owner.
- [ ] Approve the exact baseline, fixture manifest, permitted effects, limits, retention and disposal rules.
- [ ] Authorise a separate implementation task for the offline baseline harness only.
- [ ] Before executing, check no application route, network provider, remote database or scheduler is reachable. If the scope requires any of these, stop for separate authority.
