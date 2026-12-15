<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS · Capability Matrix

Initial inventory at `a655a35bea1426ec4c57d5f6f1e2de77baca9119`, `coderabbit/sports-intelligence-dual-track/87d26ef4`, clean. Offline inspection only. SHA-256 manifest sports-baseline.sha256 in Outputs: 234 tracked paths selected by sports/SICM/NFL/NBA/simulation/0042 names, matched against HEAD blobs, including 54 WP003–016 audits. The 47-file transition from WP016's parent matches all 40 WP016 manifest entries plus seven previously generated audit copies. Integrity against checkout is not independent verification of historical acceptance. WP003–009 evidence, correction, grading, retention and private scan history retained. WP010 was a planning assessment.

|Track|Baseline state and source|Open gate|
|---|---|---|
|01|IMPLEMENTED · services/sports-data/providers/nfl.ts and nba.ts normalize separate payloads; repository.ts upserts, scheduled.ts pulls configured sources. WP011 sports-matchup.ts supplies synthetic mapping, observations, snapshots.|BLOCKED_EXTERNAL_DEPENDENCY: no rights, authorized receipts, verified source depth or independent coverage.|
|02|TESTED_SYNTHETIC · WP012 sports-sicm.ts, sicm-research.ts, immutable specs/assessments; WP010 missing NFL research extractor now exists.|NBA validated rubric NOT_IMPLEMENTED. Weight discrepancy remains unapproved.|
|03|TESTED_SYNTHETIC · WP013 nfl-geometry, WP014 nfl-matched, WP015 nfl-history, WP016 nfl-qualification. Exposure, strata, leave-one-out and pressure clusters.|NBA event normalization, independent real evidence absent.|
|04|TESTED_SYNTHETIC · max-core/simulation/engine.ts, baseline.ts, nfl-scenarios.ts; WP014 paired counts and replay.|Real distributions and validated effects absent.|
|05|IMPLEMENTED · apps/worker/src/routes/sports.ts predict uses 10,000 neutral trials and fixed 0.55. Dossier abstains.|Validated replacement, prices and approval absent.|
|06|IMPLEMENTED · services/sports-accuracy/service.ts, history.ts, spread.ts, projection.ts; revisions, Brier, spread/total error and optional CLV.|Independent chronological evaluation, sufficient held-out evidence absent.|
|07|IMPLEMENTED · SportsPortalRouter.tsx five suite tabs. WP014 dossier, WP015 comparison and WP016 timeline are local research views, not proof of hosted navigation.|Integrated dual-sport validated user journey absent.|
|08|IMPLEMENTED · scheduled.ts, sports_play_events, event/replay scaffolding. sports-observations.ts owner notes are not provider data.|Authorized live and video pipeline BLOCKED_EXTERNAL_DEPENDENCY.|
|09|IMPLEMENTED · services/sports-orchestrator/commands.ts, bemax/sports-orchestrator.ts, routes/bemax-commands.ts, icvs/sports/SportsService.ts and max-core/icv/sports. Request-only ICV, proposal/audit controls.|No demonstrated operational specialist, billing or tenant isolation acceptance.|

## Catalog and routes

No existing local Worker .wrangler database found. No hosted query made. Local seed.ts declares **per league** two teams, two games (one final), two players, two standings and one synthetic injury. Never infer current rosters, actual injuries or production counts from it. No authorized data supplied in inputs. WP016 synthetic north/tide catalog is separate. No live source selected.

Worker literal paths (dynamic handlers also exist): /api/sports/accuracy, /api/sports/accuracy/, /api/sports/accuracy/model, /api/sports/games, /api/sports/history, /api/sports/injuries, /api/sports/mission-control, /api/sports/operations, /api/sports/players, /api/sports/predict, /api/sports/predictions, /api/sports/simulate, /api/sports/simulations, /api/sports/standings, /api/sports/teams.

Pages: AccuracyCenter, AccuracyClvSummary, ComparisonWorkspace, DossierReview, GameCenter, GeometryReview, LeagueFilterBar, MissionControl, MissionControlV2, PredictionClvPanel, PredictionStudio, SimulationStudio, SportsOperations, SportsPortalRouter, TeamTimeline.

Services under sports-data: baseline.ts, nfl-comparison.ts, nfl-geometry.ts, nfl-history.ts, nfl-matched.ts, nfl-qualification.ts, nfl-scenarios.ts, nfl-timeline.ts, providers/mlb.ts, providers/nba.ts, providers/nfl.ts, providers/nhl.ts, repository.ts, seed.ts, sicm-research.ts, sicm.ts, types.ts.

Migration inventory (tables declared, not hosted state):

- 0038_sports_observations.sql: sports_observations
- 0042_bemax_governor_commands.sql: bemax_command_proposals, bemax_command_events
- 0043_max_sports_core.sql: sports_teams, sports_players, sports_games, sports_standings, sports_injuries, sports_play_events, sports_simulations, sports_predictions
- 0044_max_sports_accuracy.sql: sports_leagues, sports_prediction_versions, sports_accuracy
- 0045_sports_accuracy_clv.sql: indexes / alterations
- 0046_sports_mlb_nhl_partitions.sql: indexes / alterations
- 0047_sports_mvp_governance.sql: sports_governance_log
- 0053_sports_grade_history.sql: sports_result_revisions, sports_grade_revisions
- 0054_sports_pregame_evidence.sql: sports_pregame_assessments, sports_replay_verifications
- 0055_sports_matchup.sql: sports_event_log, sports_matchup_observations, sports_matchup_snapshots
- 0056_sports_sicm.sql: sports_sicm_specs, sports_sicm_assessments

Baseline gates A–E and G blocked on real data, rights, validation or authorization. F/H/I incomplete; no operational approval. See INTEGRATION-ACCEPTANCE for post-increment dispositions.

Synthetic offline scope only. WP013 missing continuation: NOT ASSESSED. Live forecasting and production release: NO-GO pending separate authorization and validation.
