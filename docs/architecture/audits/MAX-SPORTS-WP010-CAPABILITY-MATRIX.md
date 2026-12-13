<!-- coderabbit-ai-generated:v1 -->

# WP010 · Capability matrix

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

Status applies to the specific behavior named. Tested means local synthetic or unit evidence. No row establishes production readiness. Paths abbreviated below: W = `apps/worker/src/`, T = `apps/worker/test/`, P = `apps/pages/src/pages/sports/`, D = `services/sports-data/`, A = `services/sports-accuracy/`, U = `tests/unit/sports/`, M = `apps/worker/d1/migrations/`. Test names below use their repository basenames; “inspection” is not an execution claim.

|Capability|Existing implementation|Test evidence|Status|Required work|
|---|---|---|---|---|
|NFL/NBA normalization|D providers/nfl.ts and providers/nba.ts, repository.ts|U providers-telemetry.test.ts; T sports-mvp.test.ts|Implemented and tested|Add explicit provider namespace and receipt linkage.|
|MLB/NHL normalization|D providers/mlb.ts and providers/nhl.ts|U v2-mlb-nhl.test.ts|Implemented and tested|Prove coverage for rosters, injuries and stats separately.|
|Feed lifecycle and final settlement|W scheduled.ts, index.ts|U scheduled-job.test.ts synthetic feeds|Implemented and tested|Verify individual source timing and authorization before use.|
|Catalog games, teams, schedules, scores, standing and injury rows|M 0043–0047; W routes/sports.ts|T sports-mvp.test.ts and adapter tests|Partially implemented|Durable cross-source identities, reschedules, corrections and as-of queries.|
|Roster membership over time, lineup validity and historical player statistics|Current player/team attributes, standings and play schema|Inspection; no complete temporal pipeline found|Missing|Versioned stints, effective intervals, coverage, stat definitions.|
|Source quality and freshness|W sports-pregame.ts checks synthetic observation timing; W sports-observations.ts saves owner notes|T sports-pregame.test.ts; T sports-observations.test.ts|Partially implemented|Bind real approved sources and independent capture receipts to canonical games.|
|Licensed sources and benchmark independence|scripts/capture-nfl-readiness.mjs research reference|Inspection only; script not run|Blocked by data or governance|Obtain rights, as-of timestamps, coverage and independent benchmark evidence.|
|Six supplied SICM dimensions and CI arithmetic|D sicm.ts|tests/unit/sicm-readiness.spec.ts|Implemented and tested|Add approved scale enforcement separately from historical arithmetic.|
|Observable TI, PS, FR, MG, CP, CSP measurements|No approved extractor or scoring rubric found|No executable measurement evidence|Missing|Define per-sport evidence, units, missingness and reproducible 1–5 anchors.|
|Versioned team assessments and historical comparison|Private pregame snapshots contain evidence but no SICM record|T sports-pregame.test.ts covers adjacent storage only|Missing|Persist rubric version, as-of evidence, team, opponent, dimensions and outcome link.|
|Geometry, pressure shifts, structural mismatch, collapse/spike zones|D sicm.ts marks subscores and quadrants null|Inspection and null checks|Research/proposal only|Predefine matchup axes, event windows, labels and evaluation protocol.|
|Momentum, dynamic weighting, Max Override, sport multipliers|Research placeholders or no executable path found|No approved feature tests|Research/proposal only|Separate specification, approval and comparative validation.|
|Neutral simulation, win frequencies, mean scores and margin variance|D baseline.ts; W routes/sports.ts|T sports-offline.test.ts, sports-mvp.test.ts|Implemented and tested|Retain as control; do not market as fitted probabilities.|
|Simulation input fingerprint, output, replay and version|W sports-pregame.ts; M 0054|T sports-pregame.test.ts; tests/integration/sports-pregame-restart.test.mjs|Implemented and tested|Generalize only to approved algorithms, preserve original receipts.|
|MLB/NHL distributions|services/sports-v2/sport-profiles.ts|U v2-mlb-nhl.test.ts|Implemented and tested|Calibrate expected scores and integrate explicitly; no route adoption assumed.|
|Recorded tree and user what-if comparison|W max-sim.ts; apps/pages/src/components/max-sim/scenario-lab.ts|T max-sim.test.ts, max-sim-route.test.ts; tests/unit/max-sim-scenario.spec.ts|Implemented and tested|Connect sport-specific scenarios only after feature approval.|
|Injury, lineup, pressure and coherence sensitivity|No sports response model found|No scenario attribution tests|Missing|Freeze alternatives and compare paired seeded runs with measured effects.|
|Straight-up baseline, expected score, spread, total, snapshot versions|W routes/sports.ts; M 0043/0044|T sports-mvp.test.ts, sports-spread-compatibility.test.ts|Implemented and tested|Preserve synthetic labeling and sign conventions.|
|Pregame cutoff and abstention|Scheduled-game gate; private W sports-pregame.ts decisions|T sports-offline.test.ts and sports-pregame.test.ts|Partially implemented|Require point-in-time evidence on any future real forecast path.|
|ATS, market over/under and upset probabilities|Score estimates and optional closing-line fields only|U accuracy-service.test.ts measures error, not wagers|Missing|Freeze reference lines, timestamps, favorite definition, pushes and tie rules.|
|Calibrated confidence, collapse risk, spike potential, matchup advantage|Fixed baseline confidence; no fitted signal path|Inspection of D baseline.ts and W routes/sports.ts|Blocked by data or governance|Validate labeled outcomes on independent time splits.|
|Game Center/status table, game API, prediction/simulation studios|P GameCenter.tsx, PredictionStudio.tsx, SimulationStudio.tsx|Source inspection and API tests; no current full browser journey|Implemented but insufficiently tested|Verify user flows, league coverage, pagination, status accuracy and errors.|
|User observations, descriptive form, synthetic play|apps/pages/src/pages/MaxSports.tsx; max-core/analytics/sports-form.ts|T sports-observations.test.ts; max-core/test/sports-form.test.ts; tests/unit/sports-replay.spec.ts|Partially implemented|Keep separate from trusted pregame features.|
|Unified game dossier|Separate detail endpoints, history and UI tabs|No integrated dossier demonstrated|Missing|Combine evidence, comparable teams, decisions and historical outcomes by version.|
|Straight-up, Brier, spread and total error|A service.ts, spread.ts; W routes/sports.ts|U accuracy-service.test.ts; T sports-mvp.test.ts|Implemented and tested|Separate error tolerances from ATS and market totals.|
|Probability reliability, model comparison, CLV and drift|services/sports-v2/telemetry.ts; W routes/sports-v2-telemetry.ts|U v2-telemetry.test.ts|Implemented and tested|Evaluate on real eligible cohorts; optional CLV data can be absent.|
|Confidence evaluation, sport/league cohorts, abstention coverage|Team/model filters, model leaderboard, reconciliation counts|T bemax-sports.test.ts; T sports-reconciliation.test.ts|Partially implemented|Replace confidence alias with separately defined metrics, track denominators by league/version.|
|Correction-safe grade history|A history.ts and projection.ts, M 0053|T sports-history.test.ts and history restart integration|Implemented and tested|Preserve current projection per version and separate feature-time history.|
|Reconciliation, recovery and payload limits|W sports-reconciliation.ts, sports-scan.ts, sports-scan-policy.ts, sports-bytes.ts|T sports-scan.test.ts, sports-budget.test.ts, sports-bytes.test.ts; retention restore|Implemented and tested|Stable group required; isolated use only.|
|BEEMAX orchestration and controls|W routes/bemax-commands.ts, bemax/sports-orchestrator.ts|T bemax-commands.test.ts, bemax-sports.test.ts|Implemented and tested|Keep governed reads and confirmed domain changes distinct.|
|Sports lifecycle ICV and MAX-CORE event replay|W icvs/sports/SportsService.ts, SportsICV.ts; max-core/icv/sports/ICVSports.ts|T sports-icv.test.ts and MAX-CORE sports suites|Implemented and tested|Request scope only; independent specialist execution unproven.|
|Hosted providers, runtime registrations, approved model and production operations|registries/modules/max-sport.json is planned; configuration is not health evidence|No hosted execution|Production status unverified|Separate Governor release evidence and independent runtime checks.|

## Collapse-flow research gates

These names are candidate hypotheses, not classifications returned by the current model:

|Candidate state|Evidence needed before testing|
|---|---|
|High CP / high CSP — upset zone|Pregame favorite reference, adverse-state and recovery labels, upset base rate by sport.|
|High CP / low CSP — fragile favorite|Favorite status as of cutoff, sustained deterioration and unsuccessful recovery outcomes.|
|Low CP / high CSP — live underdog|Underdog reference and verified positive shift labels. In-game observations require a separate future decision boundary.|
|Low CP / low CSP — chalk stability|Reference favorites, ordinary stability outcomes and comparison against simple persistence.|

For each sport specify observable pressure events, exposure denominator, timing, role-to-role matchup geometry, opponent adjustment, missingness and what constitutes a structural mismatch. Define collapse and spike independently of final winner. Approve explicit dimension equations and scoring anchors before fitting any threshold. Fit only on historical training windows, freeze versions, check class balance, temporal calibration and uncertainty on untouched games, and compare against simpler models. A high/low label, probability mapping or manual override must remain absent until approved. Never infer missing inputs from a final score.
