<!-- coderabbit-ai-generated:v1 -->

# Learning, evaluation and adaptation

MAX-COGNITIVE-001 · `d5c5e12` · [Architecture](MAX-COGNITIVE-001-EXISTING-ARCHITECTURE-ASSESSMENT.md) · [Matrix](MAX-COGNITIVE-001-CAPABILITY-MATURITY-MATRIX.md) · [ICVs and ICVS](MAX-COGNITIVE-001-ICV-AND-ICVS-ASSESSMENT.md) · [BE-MAX](MAX-COGNITIVE-001-BEMAX-ASSESSMENT.md) · [Roadmap](MAX-COGNITIVE-001-DEVELOPMENT-ROADMAP.md) · [Verification](MAX-COGNITIVE-001-VERIFICATION-REPORT.md)

**The code contains real offline learning mechanisms. Persistent improvement from ordinary MAX operation is unproven.** Three different questions need different evidence: can a later prompt recall a statement, can an evaluator block a candidate, and does an approved change improve future performance? Success on the first two cannot answer the third.

## Follow the experience

W = `apps/worker/src/`, M = `services/beemax-model/`. Matrix references identify tests and scope.

| Experience | What reaches a consumer | Where the trail ends |
|---|---|---|
| Completed or failed assignment (I2–I4) | D1 status, result or failure, lease and review guide next steps, retry or cancellation | No automatic conversion of a rejected draft or timeout into validated unit training. A timeout is not a negative judgment of competence. |
| Governor correction (B2–B4) | A new user statement can be extracted and found later; project/research review affects workflow progression | No general supersession rule for a contradictory older node. A review reason is not a corrected target. |
| ICV interactions (I5–I6, H1) | Approved parents inform downstream steps. W `icvs/runtime/feedback.ts` can derive binary effectiveness and mix old and new scores 4:1, merging unique memory IDs | Returns a value. No production caller found persisting it and changing D1 resolution. Confidence is not outcome quality. |
| Repeated transfers (H2) | W `manifold/discovery.ts` groups successful positive-utility transfers into a quarantined observation with unit/domain attribution. More successes increase heuristic confidence | Selection excludes failed transfers; no control group, durable dispute handling or demonstrated improvement. |
| Simulation and observation (K3, E1–E2) | Core sports summaries replay completed games. D1 settlement and `services/sports-v2/telemetry.ts` surface Brier scores, calibration gaps and drift. MAX-SIM reads stored trees | Replay checks consistency; drift can inform a person. No demonstrated automatic recalibration, common outcome join or simulation-to-reality learning in Portal. |
| Research and operational events (A2, I2, F1) | Sources support summaries, incidents can prompt attention, reviews alter eligibility to continue | No general path from accepted evidence or recurrent incident to a tested change in reasoning policy. |
| Evaluations and reviews (D1–D4) | W `governance/learning-gate.ts` checks confidence, evidence count and required peer/reality flags. W `governance/approvals.ts` can audit the decision. W `manifold/promotion.ts` can remove quarantine on a matching positive evaluation | Supplied flags do not prove independent review. No traced call from chat or assignment to approved durable promotion, re-evaluation and rollback. |

## Offline adaptation is a separate path

Read the [pipeline runbook](../../../services/beemax-model/PIPELINE.md) alongside the implementation:

1. M `model.py`, `train.py` and `test_model.py` implement a small byte-level decoder, training, checkpoint reload and dataset lineage. A synthetic loss decrease would establish optimization on that fixture, not useful general intelligence.
2. M `schemas/max_core_envelope.py` and `data/build_datasets.py` require event lines and separate approvals with hashes, licenses, uses and splits. Approved institute corpus feeds continued pretraining. Simulation → ICV attestation → verified real outcome must agree on subject, causation, correlation and partition. Supervised examples require a passing attestation and delta ≥ −0.05. Outcome optimization can include verified failures. Digests check content, not signer authority. No Worker export of that approved batch was located.
3. M `train/train_cpt.py`, `train/train_sft.py`, `train/train_grpo.py` and `data/rewards.py` implement offline stages on staged weights. Supervised masking restricts loss to assistant targets. Outcome reward uses schema, grounding, verdict and measured delta. Rollouts do not collect new operational evidence. A stored conversation or inference receipt does not meet this training contract.
4. M `eval/icv_bench.py:45` compares predictions on exactly the held-out IDs. The gate requires schema validity ≥ 0.999, zero ungrounded rate and mean outcome reward strictly above both zero and baseline. It records hashes and can fail the CLI. This is stronger than an informal confidence score, but does not certify domain coverage, prevent every regression or activate an artifact.
5. M `serve/server.py` checks structured proposals and records metadata in a SQLite outbox. W `providers.ts` validates supported inference events. A configured checkpoint digest needs operator evidence tying it to loaded weights. No automatic outbox publication, approved production checkpoint change or tested reversal was established.

## What would count as learning

For one existing unit, freeze an approved baseline and partition by subject and experience group before tuning. Record negative and disputed cases, source ownership, evaluator, decision, version and expiry. Compare the candidate and baseline blind on unseen cases, including refusal, unrelated skills and contradictions. Report numerator, denominator, failures and uncertainty by unit. Reject leakage and unsupported gains. Rehydrate the accepted version in isolation, replay the comparison, revoke a source and restore the prior version. Only a retained gain with those controls would support a bounded improvement claim. Transfer to a second unit needs its own consent and evaluation. No such end-to-end result is claimed here.
