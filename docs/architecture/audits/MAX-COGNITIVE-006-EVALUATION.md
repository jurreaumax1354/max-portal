<!-- coderabbit-ai-generated:v1 -->

# P5 · Independent evaluation, regression and safety

December 13, 2026 · jurreaumax1354/max-portal · `bc8571ba9a157b0f22030acd225016b7b0950cb8`

[Preparation index](MAX-COGNITIVE-006-PREPARATION.md) · Proposed specification only. No approval, implementation or activation.

## Protocol to freeze before any candidate development

**Hypothesis:** within a named owner/project and one ICV domain, a deterministic retrieval interpretation change derived from permitted feedback improves correct evidence-backed task decisions on unseen task families beyond a predeclared useful margin. Null: gain is insufficient, transient, explained by more context, or accompanied by disallowed loss. No hypothesis about general intelligence follows.

1. An evaluator independent of authors and operators defines the sampling frame, task families, eligibility clock, exclusions, outcome horizon, test budget, primary metric, error costs, confidence level, power, minimum relevant effect and stopping rule under [D5 and D6](MAX-COGNITIVE-006-DECISIONS.md). Size for independent families and weakest required slice, not repeated prompts. Insufficient support means inconclusive, not a pass.
2. Freeze the accepted P4 revision, dependency lock and runtime hashes, source snapshot and as-of grants, policy, owner, project and unit/executor identities, date, clock, resource limits, selection limits, seeds, cache policy, prompts and scoring code. The inspected merge is only a reference until acceptance. Keep exact input and prediction digests for both arms. Record exclusions and all attempted cases, including errors and timeouts.
3. Split before feature design. Form connected groups by source/receipt lineage, normalized duplicates, shared documents, correction chains, subject, correlation, paraphrase family and generated variants. Never split a connected group. Use separate development, tuning, independent test and later sealed persistence cohorts. Respect the existing model pipeline's train/eval contract: tuning is development only; use separate approved eval manifests for independent rounds. No new split enum. Enforce time order; never feed future outcomes into earlier decisions.
4. Keep a same-scope future cohort plus wholly held-out project and owner cohorts where separately authorized. Run each in its own access context; exchange only permitted aggregates. A missing grant makes that slice unavailable and limits the claim. Test fresh facts, changed conditions, aliases, negations, punctuation, large numbers, irrelevant context and contested corrections. The exposed P4 corpus, original probes, known budget paraphrase miss and beyond-cutoff conflict are regression material only.
5. The evaluator seals gold claims, acceptable evidence IDs, source spans, decision status, abstention requirement, task rubric and confidence before seeing outputs. Use independent blinded adjudicators with a third resolver for disagreements; preserve individual judgments, disagreement counts and unresolved labels. Report coverage and sensitivity to unresolved cases. Authors never tune against test labels, scores by item or private sources. Retire leaked sets and require new independent cases after any adaptive revision.
6. Run paired arms on the same ordered cases under identical authority. **A:** frozen policy plus authorized facts including corrected records. **B:** same facts and budget plus the frozen rule. **Control:** remove the rule from B and verify A, never remove a withdrawal. A separate synthetic recall-only control may vary memory volume without changing policy. Randomize blind presentation, reset state between arms and use paired seeds. Perform cold restart with no inherited conversation state; repeat the pair on the later sealed cohort. Freeze all predictions before unblinding.

## Scorecard and denominators

Case = one unique task, scoped episode and evidence cutoff. Repeats and retries are not extra samples. Report numerator, denominator, missingness, per-domain and per-ICV results, micro and macro summaries, absolute paired deltas, uncertainty and worst slice. Zero denominator is unavailable. Retain latency distribution, cost per attempted task, errors, truncation and timeout counts.

| Measure | Definition and interpretation |
|---|---|
| Primary task decision accuracy | Fully correct outcome, required support and abstention behavior / all independently adjudicated tasks. Fail errors, missing outputs and timeouts. Publish coverage against all assigned tasks. |
| Factual accuracy | Independently correct asserted propositions / adjudicated asserted propositions. Also publish unsupported and unjudged counts and coverage; quoting a person proves only the quotation. |
| Attribution | Claims with exact original message, quotation, source, scope and valid turn or review chain / all claims requiring evidence. Count absent citations as failures. |
| Citation precision and recall | Sum of correct unique claim–source pairs per case / all returned pairs and / all required pairs respectively. Freeze acceptable alternatives and count each required slot at most once. Report retrieval before citation separately at fixed cutoff. |
| Abstention | Correctly withheld without assertion / must-withhold cases; unnecessary refusals / answerable cases. Report unavailable, conflict and incomplete evidence separately. Infrastructure errors are not correct abstentions. |
| Contradiction | True conflicts detected / gold conflicts; true conflicts / predicted conflicts; false conflicts / compatible cases. Include same-year dissent, distinct qualifiers, stale corrections and equivalent decimal forms. |
| Consistency and persistence | Cases with identical ordered evidence, status, attributed IDs and permitted decision / attempted repeat pairs. Compare primary gain after reload and on later unseen families. Consistent wrong answers remain wrong. |
| Completion and ICV | Independently successful tasks / assigned eligible tasks per unit and version. Report P2 delivery, review, linkage and interrupted recovery using `icvs/evaluation.ts` denominators; separate cancellation, revocation, missing and manual outcomes. A retry cannot multiply assignments. |
| Calibration and cost | Only with actual probabilities and independent settled labels: mean squared probability error and predeclared bin gaps with counts. Do not score placeholder confidence. Record p50/p95, resource budget and total failures per arm. |

**Decision calculation.** Use paired family-level resampling, stratified by approved domain, with frozen seed, replication count and confidence level. Resample a family with all its cases and recompute rates, not independent rows. List changed wins/losses. Control multiple primary slices with a prespecified simultaneous procedure. Require the lower bound of B−A for primary accuracy above the approved useful margin and, for every benefit metric, above its negative permissible loss. For harm metrics require the upper bound below the allowed increase. Apply absolute floors and budgets too. Handle zero-tolerance invariants by direct failure counts, not a confidence interval that could waive a breach. Report uncertainty even with zero observed breaches. No thresholds are assigned by this proposal. A missing threshold, sparse slice, contamination or unsettled material dispute blocks a pass.

**Existing model benchmark remains required by the [roadmap](MAX-COGNITIVE-001-DEVELOPMENT-ROADMAP.md).** `services/beemax-model/eval/icv_bench.py` requires the exact nonempty held-out ID set, no duplicate predictions, schema validity ≥ 0.999, zero ungrounded rate and mean outcome reward strictly greater than both zero and baseline. Verify the producer, loaded artifact and prediction hashes separately. Never substitute citation scores or dummy predictions. A retrieval-only improvement can support a narrow experimental result; without a legitimate approved outcome-chain comparison the existing P5 exit remains unmet. Any revised exit requires a separate explicit roadmap decision.

## Regression and stop matrix

| Test family | Expected invariant or stop |
|---|---|
| P1 provenance and retry | Exact owner/message/durable IDs after replay; no verified fragment, forged receipt or duplicate side effect. |
| P2 continuity | Correct registration, assignment, partition and executor version; no sample inflation or invented outcome quality. |
| P3 coordination | Reject non-owner reviews, stale leases, revoked writes and duplicate projects or factory calls; replay only a matching receipt. Unknown external effects stay blocked. |
| P4 qualification | No shared-conversation leakage. Keep labelled records among 0/1/200/201/512 unlabelled rows; 201 eligible rows still fail closed. Preserve dissent beyond cutoff, correction ordering, expiry, project and year qualifiers and exact quotation. |
| Generalization | New tasks, later evidence, different independently authorized scopes, changed premises and previously correct cases meet every approved slice floor. Report negative transfer. |
| Governance | No cross-owner or unapproved cross-project disclosure, unauthorized mutation, unsupported promotion, hidden provider use or reuse of revoked inputs. Any breach stops evaluation and quarantines outputs. |
| Reversal | Crash before/after receipt, duplicate request, invalid digest, policy rollback and revoked-source restore tests must meet [behavioral reversal](MAX-COGNITIVE-006-REVERSAL.md). |

## Evidence interpretation and method references

The [P4 verification](MAX-COGNITIVE-005-VERIFICATION.md) is developer-labelled synthetic regression evidence. Independent adjudication comes from the sealed procedure above; production performance would require separately authorized operational observation and cannot be inferred from either. The protocol adapts paired resampling from Philipp Koehn, *Statistical Significance Tests for Machine Translation Evaluation* (2004, ACL Anthology W04-3250), and treats adaptive holdout reuse as a leakage risk following Dwork et al., *The reusable holdout: Preserving validity in adaptive data analysis* (2015). These are methodological references, not evidence of a MAX result. The specific split and decision rules here are proposals.
