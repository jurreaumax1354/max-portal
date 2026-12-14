<!-- coderabbit-ai-generated:v1 -->

# WP014 · Track B — Matchup intelligence

December 13, 2026 · `jurreaumax1354/max-portal` · `coderabbit/sports-intelligence-dual-track/87d26ef4` · `69b3a6e7887295409012caa3a3a3f42f305cdad4`. Local synthetic research only.

## Offline entry and contracts

`apps/worker/src/sports-dossier.ts` exports `buildDossier(db, snapshotId, {version, seed, trials})`. Start with a frozen synthetic NFL WP011 snapshot. It verifies the snapshot, calls WP013 `analyzeGeometry`, derives and verifies both WP012 assessments through `assessSicm` on that same ID, then runs Track A matching and bounded MAX-SIM. Only inherited synthetic assessment/spec receipts can be inserted. No new migration, route, loader or production registration. Missing confirmed identities or corrupt play packets fail closed upstream. With confirmed identities but missing plays/panels, the view preserves unavailable measurements and withheld scenarios.

`nfl-dossier-v1` separates schedule, selected source metadata, original fingerprints and exclusions from derived CI and geometry, research interpretation, scenario assumptions, and the explicit absence of a prediction. Play and panel values remain retrievable from the frozen snapshot; the geometry digest binds packet references and per-play classification. Each side retains TI plan adherence, PS late third-down outcome, FR replacement churn, MG paired pressure proxy, CP adverse turnover overlap and CSP explosive change, with evidence IDs, explanations, missing/conflict lists and limitations. CI requires all six. These supplied research panels are separate from WP013 plays and are not independently corroborated by matching. No replacement of MG or validated collapse probability.

## Scenario contract

`services/sports-data/nfl-scenarios.ts` uses the same MAX-CORE SimulationEngine as MAX-SIM Scenario Lab. `nfl-paired-replay-v1` uses the Lab shared-draw LCG and replay verification without rounding inputs to whole percentages. The stored `max-sim.ts` tree requires a probability; the offline contract avoids inventing one. Seed 1–2147483647, trials 1–10000, integers. No fitted effects or SICM coefficients.

Each supported channel requires matched exposure and two measured panels (pressure/MG, explosive/CSP, turnover vulnerability/CP). The baseline averages the two directional rates separately for defense and offense. Stress replays the higher aligned pair with identical draws. These are hypothetical repetitions of fixture frequencies; counts are marginal and cannot be summed or interpreted as joint events. Differences are stress counts minus baseline counts. Mixed/tied directions withhold stress. The fifth control assumes absent opportunities, with zero trials and no fabricated delta. The early real fixture cutoff separately exercises the actual insufficient-evidence gate. Partial baselines use only available channels.

Every run binds the snapshot, policy, normalization, geometry digest/version, matching policy, both assessment IDs/spec hashes/implementations, assumption, seed, configured and executed trials, outputs, differences or withholding reason, and limitation via canonical SHA-256. Dossier SHA-256 covers the research report and run receipts; downstream projections reference it. No wall-clock assessment insertion time enters these hashes.

## Inspection and evaluation boundary

`GameCenter` accepts an explicit private `dossier` prop. `DossierReview` renders evidence, both teams, matched strengths and vulnerabilities, conflicts, scenarios and abstention, with the legacy raw GeometryReview nested separately. Catalog and legacy research remain selectable. Run the SSR command in Track B evidence to generate the expandable two-cutoff review.

`prediction` is a reference-only handoff with decision abstain, null forecast, modelEligible false and ordered scenario fingerprints. Existing POST `/api/sports/predict` retains max-predict-baseline-v1, 10,000 neutral-baseline-v1 runs and 0.55 confidence. `accuracy` carries game, dossier, abstention, null predictionVersionId and gradeEligible false. No prediction is sent to SportsAccuracyService. Future evaluation requires a separately authorized, frozen pregame prediction version, model and inputs linked to these receipts, then existing settlement, immutable grade history and correction replay. Abstentions belong in coverage accounting, never the graded denominator.

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
