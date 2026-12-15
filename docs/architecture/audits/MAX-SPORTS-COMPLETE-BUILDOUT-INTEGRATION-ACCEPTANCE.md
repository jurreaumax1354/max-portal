<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS · Integration Acceptance

**Bounded milestone: TESTED_SYNTHETIC. Overall buildout: incomplete. No final acceptance gate passed.**

`jurreaumax1354/max-portal` · `coderabbit/sports-intelligence-dual-track/87d26ef4` · HEAD `a655a35bea1426ec4c57d5f6f1e2de77baca9119`. Started clean. Final additions: 12 implementation/style/test files and 31 audit documents (43 untracked, zero staged, zero tracked modifications). No Git publication, deployments, hosted access, fees, migration changes or operational authorization. Predecessor audit integrity: CAPABILITY-MATRIX and sports-baseline.sha256. Previous commit contains the accepted 47 working files; clocks and hashes belong to fixture evidence only.

## Acceptance gates

|Gate|Status for final requirement|Evidence still needed|
|---|---|---|
|A Data|BLOCKED_EXTERNAL_DEPENDENCY|Written NFL/NBA usage rights, coverage, historical clock and monitoring proof.|
|B Intelligence|BLOCKED_EXTERNAL_DEPENDENCY|Qualified real probes, approved labels and weighting research.|
|C Simulation|BLOCKED_EXTERNAL_DEPENDENCY|Held-out real score distributions and assumptions independently evaluated.|
|D Prediction|NOT_IMPLEMENTED|Approved calibrated challenger and authorization; current shadow gate abstains.|
|E Accuracy|BLOCKED_EXTERNAL_DEPENDENCY|Independent timed model and benchmark archives, calibration, markets and adequate sample.|
|F Product|NOT_IMPLEMENTED|Complete authenticated dual-league journeys, season breadth and product acceptance.|
|G Operations|BLOCKED_EXTERNAL_DEPENDENCY|Authorized live/media ingestion, recovery, monitoring, security and operations signoff.|
|H Integration|NOT_IMPLEMENTED|Deployed governed handshake, isolated roles and Portal-OS1 oversight proof.|
|I Commercial|NOT_IMPLEMENTED|Customer boundaries, service entitlements, support, billing and separate commercial approval.|

IMPLEMENTED means source exists; TESTED_SYNTHETIC means local fixture checks; TESTED_REAL_DATA requires actual authorized captures. VALIDATED requires independent acceptance evidence; APPROVED_FOR_OPERATION requires a separate decision. NOT_IMPLEMENTED denotes the remaining complete contract, not absence of all code. No real-data, validation or operational status granted.

## Track checkpoint results

|Track|Focused passes|Bounded status|
|---|---:|---|
|01 MAX-DATA|4|TESTED_SYNTHETIC|
|02 MAX-INTELLIGENCE|2|TESTED_SYNTHETIC|
|03 MAX-GEOMETRY|3|TESTED_SYNTHETIC|
|04 MAX-SIM|2|TESTED_SYNTHETIC|
|05 MAX-PREDICT|2|TESTED_SYNTHETIC|
|06 MAX-ACCURACY|3|TESTED_SYNTHETIC|
|07 MAX-GAME-CENTER|3|TESTED_SYNTHETIC|
|08 LIVE / VISION / REPLAY|2|TESTED_SYNTHETIC|
|09 BEEMAX / ICV-SPORTS / GOVERNANCE|3|TESTED_SYNTHETIC|

Two fictional targets: NFL and NBA each have two catalog teams, two roster entries, one bulletin, three synthetic D1 results, six separate prior segment histories and a four-tick tape. Twelve benchmark rows describe six distinct synthetic results and two seed variants, never twelve independent games. Both target decisions abstain, 0/2 eligible for evaluation. No Brier/log-loss value is a performance claim. No calibration or causal weighting established. No approved supplier evidence in the checkout; hosted state unknown. The existing neutral route remains unchanged. A shared grant or a hash is not an authentication mechanism.

## Verification

Repository root, Bash, Ubuntu 26.04.1, Node 24.21.0, Vitest 5.0.5 and locked dependencies. Disposable local D1. Commands (temporary log redirects omitted):

```bash
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-studio.test.ts
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/{sports-icv,bemax-sports}.test.ts tests/unit/sports/{providers-telemetry,scheduled-job}.test.ts tests/unit/sicm-readiness.spec.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
mkdir -p "$WORKSPACE_ROOT/output/desk"
SPORTS_DESK_DIR="$WORKSPACE_ROOT/output/desk" node --test tests/integration/sports-studio.test.mjs
```

Shared totals counted once: 24 focused passes + 16 fresh inherited passes in five files + one integrated build/reconstruction = 41 fresh; zero final failures/skips. Both typechecks passed. Node integration applies 0042–0047 and 0053–0056 in Miniflare, seeds WP016 and both new leagues, reopens both references, checks ungraded targets, scenario distributions, six prior games, two benchmark series and four replay segments per sport, and bundles React. Prior 203 reused results (159 + 21 + 23) exclude the five newly run regression files. No aggregate claims about the rest of the repository.

Iteration history: the first 20 cases skipped when the D1 fixture passed a row instead of its label to the ICV. After correcting that read, 17 passed and 3 failed: two downstream of using a pass-pressure field for runs, one due to unsupported command wording. Runs now use the explicit conversion probe and the test uses the existing grammar. Subsequent 20 and 23 pass iterations, repeated builds and TypeScript checks are not extra tests. All additional checks use the final inputs or equivalent unchanged paths.

Browser: local `python -m http.server 4180 --bind 0.0.0.0` in output/desk. `coderabbit-agent-browser open http://localhost:4180/` with click, fill, select, reload, eval, keyboard End, viewport and screenshot actions. Inspected NFL and NBA dossiers, searched Quill, opened player bulletin and 12 linked samples, checked six matched rim probes, switched level vs all and verified 500-trial replay. Saved Orbit level, reloaded, reopened, exported and imported its reference. Governor-required prediction stayed closed. Accuracy read showed two benchmark rows and the separate abstention. Replay advanced to period four with review withheld. WP016 three-game timeline and WP015 comparison opened. After tightening simulation matching, reloaded: 50-trial mismatch unavailable, matching 500-trial read consumed one unit. Mobile 390 × 844 had no horizontal document overflow. Screenshots in Outputs: desk-nfl.png, desk-nba.png, desk-sim.png, desk-accuracy.png, desk-mobile.png. No desktop session, deployed route or accessibility certification.

Total: 41 fresh + 203 equivalent prior = **244 distinct passes**. Prior package details: WP014, WP015 and WP016 TEST-EVIDENCE documents. No external review under offline-only scope, no full monorepo, production, real-provider, actual media or commercial verification.

## Next deliverables by lane

1. Obtain owner-approved sample and grant for a named league and supplier. Audit historical timestamps, costs, rate limits and permitted retention; build a durable append-only adapter and independent replay before ingestion approval.
2. Pre-register sport-specific probes, outcome labels and missingness rules. Have two independent reviewers label authorized samples. Compare unweighted and candidate approaches on untouched time windows; require formal approval before changing CI.
3. Add complete event denominators, origin-scoped lineup intervals and explicit shared-opponent graph components. Evaluate uneven time and leave-network-out sensitivity on authorized histories.
4. Implement paired game-block resampling and possession/drive transition branches with held-out score-distribution checks against neutral and simple historical benchmarks.
5. Define a signed independent model review record, pregame market snapshot revisions and model-versus-market report. Require evaluation evidence and explicit written authorization before any executable forecast decision.
6. Predefine chronological folds, independent archival receipt verification, model comparisons with paired intervals, market grading with push rules, reliability and drift thresholds. Keep abstention coverage separate.
7. Expand to many games per team, dated roster stints and a unified historical navigator. Add safe library management, accessibility tests and an authenticated staging integration only after approval.
8. Build a durable synthetic cursor/recovery harness, explicit watermark and stale-feed alarms; require licensed timed media, review workflow and operational authorization before source connection.
9. Design server-issued grants, durable idempotent usage and audit, tenancy and entitlement integration tests, product/support package and a Governor-reviewed bidirectional staging contract before any commercial activation.

Synthetic offline scope only. WP013 missing continuation: NOT ASSESSED. Live forecasting and production release: NO-GO pending separate authorization and validation.
