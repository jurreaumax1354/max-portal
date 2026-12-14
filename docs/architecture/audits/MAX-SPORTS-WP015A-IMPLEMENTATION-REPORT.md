<!-- coderabbit-ai-generated:v1 -->

# WP015 · A · Multi-game structural robustness — PASS

December 13, 2026 · `jurreaumax1354/max-portal` · `coderabbit/sports-intelligence-dual-track/87d26ef4` · `69b3a6e7887295409012caa3a3a3f42f305cdad4`. Offline synthetic NFL research only. WP013 missing continuation: **NOT ASSESSED**.

## Boundary and reproducibility

`services/sports-data/nfl-history.ts` implements `nfl-history-v1`. `history` takes 1–12 per-metric game records from a trusted synthetic analysis; `crossGame` in `nfl-comparison.ts` binds these to exact WP014 dossiers in a 2–6 record selection. This is a retrospective summary of target matchups and their frozen play histories, never a future evidence join into an earlier game. Analysis unit = canonical target game; opponent groups refer to target opponents, not the opponents in the earlier play packets. The default demonstration has three targets, three opponents and six separate prior games. Repeated observations are not proof of independence.

`apps/worker/src/sports-comparison.ts` reads only the specified immutable snapshot and verifies the recomputed geometry digest plus prior catalog receipt hashes. Each entry preserves home/away, neutral flag, cutoff, packet IDs, participants, receipt, observation, assessment IDs, policies, exclusion reasons, metric events/eligibility, counted play references and missing markers. The shared export binds inputs, history, sensitivity and scenario checks. WP014 six-panel assessments and quarter proxies stay separate from play-derived rates.

The comparison withholds cross-game analysis for repeated target IDs, incompatible specifications/policies, absent exact common team or repeated prior-game packet IDs. The reducer rejects duplicates, focal/metric conflict, self-opposition and reused packet keys. One game has no cross-game classification in the workspace. Home/away reversal swaps both pairs to focal defense, opposing offense, opposing defense, focal offense. No name matching. All metrics carry their own WP013 reasons and opportunities: explicit defensive rush/offensive block flags for pressure, sack and disruption; measured yards for explosive plays; known turnover labels for turnovers. No denominator substitution.

## Estimands

- Pooled: sum events / sum eligible opportunities, separately by unit. More opportunities carry more weight. Equal-game raw and matched: arithmetic means of per-game rates, each game once. An unavailable contributing rate prevents that mean. No weighting by CI or confidence.
- Per game: WP014 exact down, distance, pre-snap offensive score state. Shared contexts: retain labels with positive four-way minimum exposure in **every** selected game. Each game-context weight is its own minimum. Sum weighted cell rates and divide by total retained weight. No construction of cross-game matches for unsupported individual games. A WP014 withholding reason suppresses the affected aggregate. Report events, denominators, game IDs, opponent sets, retained labels, weights and unmatched mass per unit. Unmatched = eligible count minus common weight, not an assertion that specific plays were discarded.
- Opponent summaries repeat the calculation within each group; context summaries restrict to a single common label. Magnitudes are the two component rate differences. Direction requires both differences to have the same nonzero sign (1e-12 rounding tolerance); explosive direction is reversed. Positive favors the focal team, negative favors its opponent, zero means no alignment. Null means unavailable.

## Classification predicates, in order

1. **INSUFFICIENT_MULTI_GAME_SUPPORT** if no valid shared estimate or fewer than two opponents. Every removal also requires two remaining opponents and a valid estimate to compare; an otherwise stable case with an unsupported removal is insufficient.
2. Opponent flag: opponent group directions differ, with no disagreement within each opponent. Context flag: shared labels differ in direction, pooled and restricted directions differ globally or per game, or within-game supported contexts disagree. Both flags → **MIXED_OR_UNSTABLE**. A lone flag → **OPPONENT_DEPENDENT** or **CONTEXT_DEPENDENT**. These are patterns of association, not attributions of cause.
3. Otherwise **MIXED_OR_UNSTABLE** for differing game directions, disagreement with equal-game matched direction, a direction-changing omission or no aligned direction. The remaining supported, aligned case is **ROBUST_ACROSS_GAMES** within this synthetic policy only. Component flags, underlying summaries and omissions remain inspectable.

Leave-one-out recomputes common support and both gaps after each target omission. Status, signed gap deltas and remaining IDs distinguish a direction-setting game from an unsupported omission. No significance test. Missingness is a separate experiment: `deletionSensitivity` removes only listed synthetic references, recomputes WP013/014, and compares observed directions and gap magnitudes. The workspace omits the first pressure positive in each profile where present, retains mask and before/after per dossier, and reruns the cohort if all probes exist. No substitution for genuinely unknown opportunities, no invented negative outcomes. “Remains” includes a stronger retained direction; weaker requires both gaps to shrink.

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
