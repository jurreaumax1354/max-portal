<!-- coderabbit-ai-generated:v1 -->

# WP010 · Predictive suite architecture reconciliation

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

**PASS for architecture reconciliation and planning only.** The product currently supports catalog exploration, descriptive form, synthetic scenarios, baseline prediction snapshots and correction-aware scoring. It lacks an approved evidence-to-forecast model. A repeatable simulation or a successful restore does not establish forecast skill. No sports implementation changed in WP010. See [capability matrix](MAX-SPORTS-WP010-CAPABILITY-MATRIX.md) and [roadmap](MAX-SPORTS-WP010-PREDICTIVE-ROADMAP.md).

## What exists and who owns it

1. **MAX-DATA / sports catalog.** `apps/worker/src/index.ts` delegates scheduled sports work to `apps/worker/src/scheduled.ts`: optional NFL/NBA/MLB/NHL feed URLs, shape checks, retry limits, telemetry, per-league failure isolation and pending final settlement. `services/sports-data/providers/nfl.ts`, `nba.ts`, `mlb.ts`, `nhl.ts` normalize external payloads; `services/sports-data/types.ts` and `services/sports-data/repository.ts` define and batch-upsert league, team, game, player, standing and injury rows. NFL/NBA have richer availability inputs than MLB/NHL. This is a mutable catalog. A league prefix alone does not establish a provider-independent fixture identity, point-in-time roster or trusted receipt. No feed was enabled.
2. **Evidence.** `apps/worker/src/sports-observations.ts` handles owner-specific past/current final-score notes and Governor-only idempotent writes with source URLs; those notes are not pregame observations. `scripts/capture-nfl-readiness.mjs` is an ESPN Week 14 research script with a single bookmaker reference; it was not run. It builds matchup IDs differently from the NFL provider. Never join by team labels alone. `apps/worker/src/sports-pregame.ts` privately freezes synthetic game context, timestamps, source references, findings, decision, simulation input, output and fingerprints. It rejects or abstains on deficient evidence. The ordinary prediction route does not require that adapter.
3. **SICM-001.** `services/sports-data/sicm.ts` accepts Team Identity (TI), Pressure Stability (PS), Fragmentation Risk (FR), Matchup Geometry (MG), Collapse Probability (CP) and Coherence Spike Potential (CSP). `tests/unit/sicm-readiness.spec.ts` exercises arithmetic and unknown/nonfinite input. The required scale is 1–5; the function checks finite values, not that interval. Repeating supplied inputs reproduces CI, but nothing establishes the scores from source observations. `max-core/analytics/sports-form.ts` compares two supplied games descriptively; it does not compute TI or momentum.

`CI = TI + PS + (5 - FR) + MG + (5 - CP) + CSP`

All six coefficients have equal magnitude. FR and CP are inverted, with contributions 4 through 0 on the stated scale. Heavier FR/CP weighting in research prose conflicts with this formula. Preserve it; any alternative needs a separate version, review and out-of-sample evaluation. `sicm-001-research-unapproved` identifies a research placeholder, not a persisted score version. No observed dimension-to-source mapping, immutable assessment history, sport-specific rubric, geometry subscores or joined outcome evaluation was found.

4. **MAX-SIM.** `services/sports-data/baseline.ts` uses league, runs and seed. It returns home/away win frequencies, expected scores, spread, total and margin variance, not empirical quantiles or fitted team strengths. Simulation ties count toward home; grading handles ties differently. `services/sports-v2/sport-profiles.ts` separately supports discrete MLB negative-binomial and NHL Poisson trials with supplied score expectations and venue factor. No call from the primary predictor found. `apps/worker/src/max-sim.ts` reconstructs recorded scenario trees at `/api/max-sim/games/:id/latest`; `apps/pages/src/components/max-sim/scenario-lab.ts` compares two user-supplied chances using a shared draw through MAX-CORE. Neither implements a sports pressure, lineup or coherence response model.
5. **MAX-PREDICT.** `apps/worker/src/routes/api.ts` dispatches `apps/worker/src/routes/sports.ts`. POST `/api/sports/simulate` allows 1–25,000 trials. POST `/api/sports/predict` requires a future scheduled game, uses 10,000 trials of `neutral-baseline-v1`, accepts `max-predict-baseline-v1`, sets confidence to 0.55 and stores simulation, active prediction and version history. The optional seed defaults to a clock-derived value; recorded seeds support replay. Two matchups in the same league at the same seed have no team-specific input to this function. Neither CI nor injuries alter these predictions. A pregame clock check does not establish a source cutoff.
6. **MAX-GAME-CENTER.** `apps/pages/src/main.tsx` mounts `/portal/domains/max-sports/suite/*`. `apps/pages/src/pages/MaxSports.tsx` offers catalog cards, observations, form comparison, a synthetic play and Scenario Lab. `apps/pages/src/pages/sports/SportsPortalRouter.tsx` exposes games, predictions, simulations, accuracy and operations. `GameCenter.tsx` displays matchup/date/status/score with All/NFL/NBA filters. `apps/pages/src/hooks/useSports.ts` polls the catalog; GET games returns at most 250 ordered by descending game date. Current/upcoming/final visibility depends on stored rows. Separate studios generate baseline snapshots and simulations. Game and team detail APIs exist; a unified as-of matchup dossier with linked evidence, comparisons and model reasons was not established. UI statements are source inspection, not a hosted browser journey.
7. **MAX-ACCURACY.** `services/sports-accuracy/service.ts` grades straight-up outcome, Brier score (tie target 0.5), absolute spread error within 3.5 and total error within 4.5. These tolerances are not ATS or over/under wins against contemporaneous lines. `services/sports-accuracy/spread.ts` normalizes sign; negative home spread favors home. `/api/sports/accuracy`, `/team/:id` and `/model` variants report samples, ten home-probability bins and mean Brier. `confidenceAccuracy` duplicates win accuracy. `services/sports-v2/telemetry.ts` provides model grouping, log loss, calibration gap, optional closing-line value and drift. Reporting a gap is not fitting a calibrator. `history.ts` and `projection.ts` under `services/sports-accuracy/` preserve old grades and select current outcomes. Multiple forecast versions still require an explicit evaluation cohort rule.
8. **MAX-GOVERNANCE.** D1 under `apps/worker/d1/migrations/`: 0038 observations, 0042 command proposals/events, 0043 catalog/simulation/prediction, 0044 versions and grades, 0045 optional CLV, 0046 league indexes, 0047 audit logging, 0053 result and grade revisions, 0054 immutable assessments and replay verification. Files establish repository intent, not hosted state. WP006–009 use `apps/worker/src/sports-reconciliation.ts`, `sports-scan.ts`, `sports-scan-policy.ts` and `sports-bytes.ts` for private inspection, byte limits, keyed retries and recovery. No analytics step may rewrite evidence or repair missing history.

## Interoperability

MAX-SPORTS owns catalog semantics, models, decisions and grades. BEEMAX parses bounded requests via `services/sports-orchestrator/commands.ts`; `apps/worker/src/bemax/sports-orchestrator.ts` invokes domain operations. `apps/worker/src/routes/bemax-commands.ts` handles governed proposal, confirmation, audit and replay. Private correction and reconciliation adapters remain isolated. Portal-OS1 presents Governor oversight. `registries/modules/max-sport.json` says planned and names icv-sports. `apps/worker/src/icvs/sports/SportsService.ts` registers a request-local active module and verifies event replay using `SportsICV.ts` and `max-core/icv/sports/ICVSports.ts`. The result is REQUEST_ONLY. MAX-CORE provides kernel, events, provenance and simulation primitives. Neither a registry entry nor request-local initialization proves deployed specialist health, permission or predictive intelligence. No seven-specialist predictive implementation was established. Marketplace retains no role in this private workflow.

## Proposed additive decision contract — not an existing API

Keep existing baseline DTOs. Add a versioned, private discriminated union, never fill missing outputs with zeros. Every reference must resolve to the same game, team, version and evidence boundary.

```text
Decision = Context & (Abstention | Forecast)
Context = contractVersion, decisionId, origin, gameId, leagueId, sport, season,
          homeTeamId, awayTeamId, kickoffUtc, assessedAtUtc, informationCutoffUtc,
          assessmentVersion, modelVersion?, evidenceRefs[], findings[], provenanceHash
EvidenceRef = snapshotId, sourceId, sourceRef, observedAtUtc?, retrievedAtUtc?,
              effectiveAtUtc?, freshness, completeness, fingerprint
Abstention = kind: abstention, reasonCodes[], missingInputs[]
Forecast = kind: forecast, predictionId, predictionVersionId, issuedAtUtc,
           modelVersion, modelArtifactHash, homeAssessment?, awayAssessment?,
           winProbabilities?, projectedScore?, homeSpread?, projectedTotal?,
           ats?, totalPick?, confidence?, calibration?, simulationRefs[], limitations[]
TeamAssessment = teamId, assessmentId, rubricVersion, evidenceRefs[],
                 TI, PS, FR, MG, CP, CSP, CI, geometryComponents?, explanationRefs[]
SimulationRef = simulationId, algorithmVersion, seed, trials, inputHash, outputHash, replayStatus
MarketPick = lineId, sourceRef, observedAtUtc, line, side, settlementRuleVersion
Calibration = methodVersion, cohort, windowEndUtc, sampleCount, validationRef
```

- Origin must distinguish synthetic baseline, research and any future approved model. Require cutoff ≤ issue time < kickoff; retrieval and observation cannot postdate cutoff. Unknown timing cannot establish pregame eligibility. Abstentions may lack references, never contain picks or enter grade denominators. Preserve per-field unavailability reasons. Forecasts require evidence, a validated output for their declared target and an immutable version; no implicit conversion of historical rows.
- CI requires all six approved scores. CP/CSP are ordinal assessments, not probabilities. Keep optional calibrated collapse, spike, matchup and upset estimates separate with explicit target, horizon, reference favorite and validation metadata. Specify tie treatment and probability normalization per league before use. Require timestamped lines and push rules for market picks. Calibration metadata is absent until independently evaluated.
- Current support: IDs, baseline outputs, stored versions and simulation links; private fixture decisions, hashes and replay. Proposed: unified contract, trustworthy as-of identity, artifact/version governance, scored teams, geometry components, line-bound picks and a validated calibration layer.

## Verification

Additional commands from repository root, both exit 0:

```bash
node_modules/.bin/vitest run --maxWorkers=3 apps/worker/test/max-sim{,-route}.test.ts tests/unit/{max-sim-scenario,bemax-simulation-command,sports-replay}.spec.ts > /tmp/wp10tests 2>&1
npm run test -w max-core -- test/icv-sports.test.ts test/sports-form.test.ts test/integration/sports-feedback.integration.test.ts test/integration/sports-runtime.integration.test.ts > /tmp/wp10core 2>&1
```

19 tests in five files plus seven MAX-CORE tests in four files. Zero failures/skips. Reused the 131 WP009 checks as applicable; no double counting. See [WP009 evidence](MAX-SPORTS-WP009-TEST-EVIDENCE.md). No live sports data or predictive comparison was run.
