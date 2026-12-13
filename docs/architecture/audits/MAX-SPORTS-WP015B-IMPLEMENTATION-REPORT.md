<!-- coderabbit-ai-generated:v1 -->

# WP015 · B · Game Center comparison workspace — PASS

December 13, 2026 · `jurreaumax1354/max-portal` · `coderabbit/sports-intelligence-dual-track/87d26ef4` · `69b3a6e7887295409012caa3a3a3f42f305cdad4`. Offline synthetic NFL research only. WP013 missing continuation: **NOT ASSESSED**.

## How to inspect it

Open the generated `comparison/index.html` in the local preview. `apps/pages/src/pages/sports/ComparisonWorkspace.tsx` accepts `entries` produced by `apps/worker/src/sports-comparison.ts`. This private React workspace composes the existing GameCenter dossier view; there is no live loader or public route. Select two to six distinct dossiers (five supplied), use the first as reference, add or remove columns, then switch among Matchups, Geometry, Scenarios and Sources. Expand references, robustness diagnostics or original dossiers. To compare historical evidence, remove the third column and select week-1 10:00 UTC opposite week-1 16:00 UTC. Select week-2 nfl-panel-v2 to inspect incompatibility. Each cutoff is synthetic.

`services/sports-data/nfl-comparison.ts` snapshots the selection before asynchronous verification. Source metadata, eligibility/exclusions and prior receipts are distinct from derived SICM scores and matched rates, interpretations, scenario assumptions and the abstaining prediction projection. Six home/away dimensions retain missing status, explanations and evidence. Comparisons are by role, with identities visible, not a longitudinal score change for unrelated teams. The first dossier is compared with each other column. Difference records carry both hashes: dossier/cutoff IDs, snapshot selections, assessment IDs, geometry digests or scenario fingerprints. Changes in selection, geometry, matching, normalization, panel specification/implementation or algorithm are flagged. No normalization across versions. Every cohort finding comes from Track A and remains separate from the original WP014 dossier.

## Replay, export and coverage

Replay scenarios rechecks immutable report and run SHA-256 digests, source links, matching and supported WP014 MAX-SIM output with its original seed, trials and assumptions. Configured trials and executed trials remain distinct. Unsupported simulation algorithms are unavailable; intentional abstention controls are withheld. Event counts and deltas are paired marginal fixture counts, not joint outcomes or win probabilities. A change of scenario assumption, seed/trials or algorithm is identified separately.

`nfl-comparison-v1` exports JSON containing the selected WP014 derived dossiers with evidence references, role and prior-game identities, timestamps, policies, exclusions, sensitivity masks, comparisons, assessments, algorithm/configuration, input and signed run fingerprints, replay states, differences, history and coverage. Input hashes cover sources, algorithm, configuration, name and assumption; WP014 run hashes bind outputs as well. The comparison SHA-256 covers the report excluding its own hash. Verify export checks that digest, reconstructs the comparison from the embedded derived inputs and compares the reconstructed digest. No raw provider feed or database is embedded. This establishes consistency, not authenticity; the frozen source database is needed to independently derive panels, prior-game receipts and omission probes. The file verifier does not replace the active selection.

Denominator = distinct canonical game IDs in the selected synthetic NFL dossiers. A repeated cutoff never adds a game. Complete requires every selected view of that game to have both CIs, all five matched measures, no geometry rejection and no unresolved snapshot conflict. Partial is its complement. This definition concerns core research availability, not complete historical coverage. Other categories overlap:

- Abstained: any selected explicit abstention. Accuracy eligible: every selected view gradeable and non-abstaining; this contract only accepts abstentions, therefore zero. No accuracy calculation.
- Incompatible: at least one selected view conflicts with any other selected version. Low support: at least one matched metric unavailable, including missing evidence. Cross-game insufficiency is reported separately.
- Replayed: every selected view has at least one verified executed run and no unsupported replay; deliberately withheld controls do not count as successful runs.

No MAX-PREDICT behavior changed. The existing baseline, fixed confidence and corrective grading pathways retain their WP014 contracts.

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
