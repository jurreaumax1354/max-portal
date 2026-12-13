<!-- coderabbit-ai-generated:v1 -->

# WP010 · Predictive product roadmap

`jurreaumax1354/max-portal` · `coderabbit/max-sports-repository-audit/4552b5cc` · starting and final HEAD `c1694b65b0fc05d09183278f2be7b01852fa40f2` · December 13, 2026. Uncommitted local fixtures only. **Live forecasting and production release: NO-GO.**

**Recommendation: WP011 — Canonical game identity and an as-of matchup evidence card.** Build a thin, usable slice from the existing catalog to Game Center before adding any score. This is a proposal, not implementation authorization.

## Why this first

`services/sports-data/providers/nfl.ts` builds a game ID from an external ID; `scripts/capture-nfl-readiness.mjs` uses a season/week/team label and stores the event ID separately. `services/sports-data/repository.ts` updates current facts. A future model must be able to answer “which game, which observations, available when?” before comparing the teams. Otherwise replaying the seed only reproduces an output using unknown or revised inputs.

## WP011 acceptance slice

1. Use two synthetic NFL source formats and an existing D1 catalog game. Define a stable internal game ID, league, season, participant IDs and roles. Resolve source namespace plus external ID to that identity. Preserve original IDs; never automatically merge on team names, kickoff or score. Surface ambiguous rematches, duplicate IDs, changed participants and reschedules for review.
2. Extend existing sports-data types and repository adapters. Record source reference, observed/retrieved/effective times where known, immutable payload fingerprints, schema version and freshness findings. Keep the scheduled kickoff revision that was known at the decision cutoff. Do not convert staff result notes into pregame evidence.
3. Add a private read projection keyed by game and cutoff using the existing Worker sports route conventions. Return both teams, schedule, available recent completed results, known availability, evidence IDs and explicit missing, stale, invalid or conflicting data. Exclude observations acquired after the cutoff even when they describe an earlier event. Preserve WP009 byte limits; oversized input is an error, never a model decision.
4. Add a read-only matchup card to `apps/pages/src/pages/sports/GameCenter.tsx` via `apps/pages/src/hooks/useSports.ts`. Show as-of time, team comparison, source age, missingness and lineage. Label synthetic records. No invented scores, win chance, CI, betting signal or default confidence.
5. Prove that duplicate imports are idempotent, conflicting identities remain unresolved, kickoff changes retain history, postgame corrections never leak into pregame views, stale sources remain flagged, and the same cutoff reproduces the same evidence fingerprints after restart. Include API and rendered card tests. One game, two teams and two cutoffs are sufficient for the first vertical slice. No live ingestion or hosted writes.

## Ordered delivery gates

|Order|Increment and reuse|Exit evidence before proceeding|
|---|---|---|
|1|WP011 catalog identity and evidence card, above|Stable keys, immutable source receipts and replayable pregame view.|
|2|Versioned SICM-001 assessments using `services/sports-data/sicm.ts`|Reviewed single-sport measurement specification for every dimension; 1–5 validation, unknown handling, repeatable team/opponent assessments and reference tests. No implicit weights.|
|3|MAX-SIM controlled scenarios using `services/sports-data/baseline.ts`, `services/sports-v2/sport-profiles.ts` and existing replay receipts|Freeze features, scenario changes, seed and algorithm; compare to unchanged baseline on common draws. Document sport-specific tie rules, distributions and uncertainty. No arbitrary injury penalties.|
|4|MAX-PREDICT decision contract and candidate model in `apps/worker/src/routes/sports.ts`|Versioned discriminated output, explicit abstention, point-in-time training data, no future leakage, independent model registry decision, offline reproducibility. Keep baseline as comparator.|
|5|MAX-GAME-CENTER decision review|Link each matchup to reasons, dimensions, missing inputs, scenarios, model version, cutoff and accepted grade. Test permissions and synthetic/abstained/historical labels in the actual Portal.|
|6|MAX-ACCURACY evaluation through `services/sports-accuracy/` and `services/sports-v2/telemetry.ts`|Predeclare one eligible forecast per evaluation question. Time-ordered holdouts, coverage and abstention by league, reliability, Brier, log loss, score errors and uncertainty. Evaluate ATS/total picks only against lawful timestamped lines with explicit pushes. Keep grade corrections auditable.|
|7|Governed readiness review|Governor-approved data rights, operational health, thresholds, prospective shadow evidence, failure/rollback criteria and independent release decision. Passing offline tests alone cannot open this gate.|

## Decision owners and limits

MAX-SPORTS owns sports semantics, evidence, decisions and evaluation. MAX-CORE contributes runtime primitives; BEEMAX coordinates through existing scoped commands; Portal-OS1 provides oversight. Avoid new independent authorities, duplicate simulation engines or a parallel accuracy ledger. Keep Marketplace separate. No target performance, coefficients or activation thresholds have been assigned. The Governor must approve data rights, measurement definitions, any revision to CI, validation methodology and operational progression separately.
