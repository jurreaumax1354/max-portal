<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS MVP implementation

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:25ec38aab5320e9b75e9c50db569be9f6cc2be2191c12e10ab688045ca66de49 -->

Portal-OS1 hosts the sports interface. BEEMAX is the interaction and orchestration layer; the sports domain retains its own data, simulation, prediction and governance responsibilities. The BEEMAX prompt recognizes a bounded set of sports requests for current and upcoming games, model accuracy, today’s highest-confidence NFL or NBA prediction, prediction changes, simulations and predictions. It uses the existing Governor command boundary and its audit events; writes require confirmation and recheck the selected game before execution. Team names, full names and abbreviations resolve only if exactly one upcoming game matches. The maximum batch is 25,000. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:cc5d20f56e810fcd73a147044832b4a4b4e36a1897e34859be202a128f3f62b6 -->

Today means UTC; accuracy covers the shared NFL and NBA catalog and is not owner-specific.

<!-- /coderabbit-ai-generated:v1 --> Prediction changes compare stored home win probabilities. The neutral baseline is not calibrated.

The current orchestration is application code, not registered ICVs or a provider-selection service. Specialized sports ICV registration, natural-language commands beyond this grammar, sports memory, and provider selection remain future work. Oracle, market, scout, digital twins, vision, replay expansion and commercialization are outside this MVP slice.

<!-- /coderabbit-ai-generated:v1 -->

## Data and operation

The existing scheduled Worker accepts normalized NFL and NBA JSON feeds through `NFL_FEED_URL` and `NBA_FEED_URL`. The payload shapes are `RawNflPayload` and `RawNbaPayload` in `services/sports-data/types.ts`. They include teams, games and scores, players, standings and injuries. D1 stores these records; the fixtures in `services/sports-data/seed.ts` are synthetic. No live feed is configured by this change and no feed licensing, freshness or provider health is verified. A sports stats feed and table are not yet implemented. Existing other-league integrations are retained, while the new suite navigation is limited to NFL and NBA.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:95523fba9e2f1140c7eadb7174e6ff17ea30895eeddffc8c5a36b8d9660fcff3 -->

Apply D1 migrations with `npm run db:migrate:local` locally or through the existing controlled deployment process. The scheduled job ingests configured feeds and settles eligible final games. Check Worker logs for feed and settlement errors. A corrected final score is not automatically regraded; correction history and recovery for that case remain outstanding. Monitor feed freshness independently and retain D1 backups before deployment. Sports mission control reads actual NFL and NBA catalog, prediction, simulation and accuracy counts from `/api/sports/operations`. A configured feed is reported as unverified; this snapshot does not establish provider health, freshness or registered ICV activity. BEEMAX can open the view with ‘Open sports mission control’.

<!-- /coderabbit-ai-generated:v1 -->

## Simulation, prediction and governance

New predictions require a scheduled game before kickoff and atomically store a 10,000-run simulation, seed, algorithm version, outputs, prediction and immutable version. The model is a neutral synthetic baseline, independent of teams, injuries and standings; its fixed 55% confidence is not calibrated. Do not treat its results as validated forecasts. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a20b3d03cdd7e4beeb56e24ec44a9c081814464d857f6dbb5e9e38a37442e27b -->

Margin variance describes the simulated home-minus-away score distribution. API responses use a home handicap: a negative projected spread favors the home team. For historical records, the API compares the stored spread with the rounded difference between the stored projected scores and converts identifiable legacy values. A spread that matches neither convention is returned as null and excluded from spread accuracy; `spreadSampleSize` reports how many records were graded. Settlement refuses to grade a game with an unclassifiable spread. Historical prediction and simulation values are retained unchanged. Old predictions have no simulation link and their original simulation inputs cannot be recovered.

<!-- /coderabbit-ai-generated:v1 -->

New prediction snapshots and simulation records cannot be updated or deleted; deactivation and creation are logged. `GET /api/sports/history?gameId=...` returns retained snapshots and their simulation IDs. Existing Worker access controls and access audit apply. Concurrent requests that race on a version number may fail and can be retried. Only versions created before kickoff are eligible for grading. The accuracy endpoint aggregates settled snapshots, including multiple versions of a game, and reports Brier score and probability calibration. The compatibility field `confidenceAccuracy` currently mirrors win accuracy and does not measure calibration of confidence.

## Validation and limitations

The MVP integration test exercises NFL ingestion, authenticated catalog access, reproducible simulations, versioning, immutability, final-score settlement and accuracy. Live provider integration, realistic model development and held-out calibration, sports statistics, automatic score corrections, operational monitoring and production readiness remain required before the product can be considered complete.
