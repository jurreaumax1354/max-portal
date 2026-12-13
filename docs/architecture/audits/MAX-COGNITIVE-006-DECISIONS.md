<!-- coderabbit-ai-generated:v1 -->

# P5 · Governor decision register

December 13, 2026 · jurreaumax1354/max-portal · `bc8571ba9a157b0f22030acd225016b7b0950cb8`

[Preparation index](MAX-COGNITIVE-006-PREPARATION.md) · Proposed specification only. No approval, implementation or activation.

**All ten decisions are open. No named authority, consent, retention interval, performance margin or budget has been supplied.** Recommended options are proposals, not operative policy. The Governor must identify accountable people and document authority. Named roles below are required decision participants for this proposal, not newly granted permissions. A refusal or deferral may explicitly exclude a pathway but cannot authorize an experiment that depends on it.

| ID | Decision and recommended option | Alternative and consequence | Risk and exact evidence needed | Required authority |
|---|---|---|---|---|
| D1 | Scope: one isolated query-interpretation comparison for a named unit, project and owner; specify hypothesis and excluded effects | Defer for lack of authorized cases; broader scope needs a new design | Confounded gains. Sign scope, unit/version, boundary, permitted operations and cost ceiling | Governor plus BE-MAX service owner and participating ICV owner |
| D2 | Inputs: allow only listed rights-cleared, independently checked records; synthetic fixtures first | Synthetic-only study limits factual claims; exclude unclear rights | Misattribution. Sign source manifest, purposes, reviewer mandates and split; adjudicate conflicts before eligibility | Governor and each source/project owner, with data custodian and rights holder |
| D3 | Retention: separate terms per data class, earliest applicable expiry, no implicit extension | Ephemeral-only where permitted; cannot prove later persistence without retained approved artifacts | Over-retention or unverifiable results. Set clock origin, durations, readers, storage, review and backup expiry | Governor, source owners and records/privacy custodian |
| D4 | Deletion: freeze use immediately, trace descendants, verify removal and restore exclusions | Quarantine entire scope if lineage is incomplete; no further consumption | Resurrection. Define revocation channel, authorized requester, deadlines, holds, backup purge and proof owner | Governor with data custodian, affected owner and service operator |
| D5 | Independent evaluation: separate builders, holdout custodian and blinded domain adjudicators | External evaluator with limited approved access, or defer if no independent labels | Leakage or bias. Appoint evaluator, mandate, test budget, sampling frame, adjudication and disclosure rules | Governor appoints; independent evaluation lead and domain owners attest |
| D6 | Thresholds: paired predeclared useful gain plus per-slice limits; zero tolerance for boundary and authority violations | Require stricter no-loss margins or collect more evidence under a new mandate | Aggregation hides harm. Set primary gain, slice floors, uncertainty, sample size, latency/cost, equivalence and stopping rules before exposure | Governor with evaluation lead, ICVS verification lead and service owners |
| D7 | Model approval: explicitly exclude changes to weights, routing and serving from the pilot | Separate future proposal with approved real chains, trusted loaded digest and full benchmark; no implicit handoff | Irreversible influence. Record exclusion or separate signed artifact-specific mandate and applicable model benchmark disposition | Governor and model owner; independent Institute approval before production routing, plus release authority for release |
| D8 | Reversal: name operator, require trusted clean predecessor, current permissions and witnessed effective-behavior parity | Quarantine when no clean rollback exists; reject non-reversible candidates | Stale policy or external effects. Set recovery budget, kill authority, equivalence rule, disposal proof and escalation contact | Governor delegates stop and restore to accountable operator; independent evaluator witnesses and custodian verifies removal |
| D9 | Individual vs collective: isolate one ICV. Freeze other units, coordination and shared state | Later P7 transfer comparison only after its prerequisites and a new decision | Contagion or negative transfer. Record recipient set, dissent handling, source and destination regression limits | Governor, ICVS coordination owner and every participating unit owner |
| D10 | Cross-project reuse: deny by default, including same-owner linked threads | Separately authorize one source-to-recipient purpose and withdrawal chain; no general federation | Owner or project disclosure. Require bilateral scope grants, recipient revalidation and downstream revocation receipts | Governor and both project/data owners, with boundary and custody review |

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:862b7d875de58279aebd2d28873986a4e2a359d52a062e15f9ac08003057bc12 -->

## DUAL-002 · Dependencies and requested disposition

All ten decisions are **OPEN**. The table above specifies the recommendation, alternative, risk and authorities for each; record individual dispositions before any P5-01 execution. The operational effects and dependencies are:

| ID | Consequence and gate | Status |
|---|---|---|
| D1 | Scope fixes the one ICV/project and budget; depends on D2, D9 and D10. Blocks fixture freeze. | Open |
| D2 | Only manifest entries with purpose and rights may be used; depends on D1, D3 and D4. Blocks read or export. | Open |
| D3 | Sets permitted artifact lifetime and custodian; depends on D2. Blocks persistence and later replay until terms set. | Open |
| D4 | Withdrawal invalidates descendants; depends on D2, D3 and D8. Blocks use if exclusion and disposal cannot be proven. | Open |
| D5 | Independent custody and reviewers separate authors from adjudication; depends on D1 and D2. Blocks evidentiary evaluation. | Open |
| D6 | Predeclared bounds prevent retrospective acceptance; depends on D5. Blocks scoring or later treatment comparison. | Open |
| D7 | Explicitly exclude weights, routing and serving changes for this package; depends on D1. Any model proposal needs separate authority. | Open |
| D8 | Defines operator and current-policy restoration; depends on D3 and D4. Blocks execution without a safe predecessor and test plan. | Open |
| D9 | Freeze other ICVs and coordination; depends on D1. Blocks shared state or collective changes. | Open |
| D10 | No cross-project reuse in this proposal; depends on D1, D2 and D4. Blocks transfer or mixed-scope inputs. | Open |

Return signed decisions against the [P5-01 proposal](MAX-COGNITIVE-006-P5-01.md). Deferral preserves the block where the package depends on that decision.

## Decision receipt and exit

<!-- /coderabbit-ai-generated:v1 -->

For each ID supply decision (approved, rejected or deferred), accountable person and delegated role, co-signers, document version and SHA, chosen option and exact parameters, exclusions, effective time, expiry, rationale, evidence reference, revocation process and UTC signature. Bind the set to one proposal digest. Superseded signatures remain history only. No unanswered field defaults to permission. Formal P4 acceptance and a complete, consistent, in-force set of D1–D10 decisions are required before [implementation](MAX-COGNITIVE-006-ROADMAP.md). Model, deployment, transfer and schedule authority remain separate even if every decision is recorded.
