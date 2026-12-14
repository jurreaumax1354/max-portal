<!-- coderabbit-ai-generated:v1 -->

# WP014 · Track B — Test evidence

December 13, 2026 · `jurreaumax1354/max-portal` · `coderabbit/sports-intelligence-dual-track/87d26ef4` · `69b3a6e7887295409012caa3a3a3f42f305cdad4`. Local synthetic research only.

Bash, repository root, Ubuntu 26.04.1, Node 24.21.0, Vitest 5.0.5, isolated Miniflare D1. Locked tools restored with `npm ci --ignore-scripts --no-audit --no-fund --prefer-offline --fetch-retries=1` (340 packages). Local fixtures only. Commands exited 0. Zero failures and skips.

```bash
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-dossier.test.ts
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-{sicm,offline,history,pregame,reconciliation,scan,budget,bytes,mvp,spread-compatibility}.test.ts apps/worker/test/max-sim{,-route}.test.ts tests/unit/{max-sim-scenario,bemax-simulation-command,sports-replay}.spec.ts tests/unit/sports/accuracy-service.test.ts
mkdir -p "$WORKSPACE_ROOT/output/demo"
SPORTS_REVIEW_HTML="$WORKSPACE_ROOT/output/demo/index.html" node --test tests/integration/sports-dossier.test.mjs
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
```

4 dossier tests passed: cutoff/partial CI, source and abstention separation, reproducibility/assumptions/versions/bounds and panel suppression, unchanged prediction route. 107 inherited tests in 16 files passed including SICM, MAX-SIM, correction, grading, spread, replay and reconciliation controls. One integrated Game Center SSR test passed using 0042–47 and 0053–56. Both typechecks passed. Earlier four-test and SSR passes before strengthening the fixture are not counted twice. Shared restart/restore evidence in Track A.

Synthetic `research`, 2099-01-01 UTC. At 10:00 the late play packet and a panel are excluded; home CI unavailable, all scenarios withheld. At 16:00 both six-dimension assessments are available (h 23, a 20). Matched pressure favors h and explosive overlap favors a. No aggregate winner. Raw pressure 75% vs 12.5% becomes 50% vs 25%; the test asserts the 37.5% baseline and 50% stress, preventing raw substitution.

|Seed 42, 1000 trials per channel|Baseline counts D/O|Stress D/O|Difference D/O|
|---|---|---|---|
|Pressure|356 / 356|487 / 487|+131 / +131|
|Explosive|276 / 276|318 / 318|+42 / +42|
|Turnover|66 / 66|152 / 152|+86 / +86|
|Withheld control|Unavailable|No trials|Unavailable|

Late snapshot `d45b47d702d38397c0d263c3cdeee7098d698b77c481621231218581dcaf6e4e`, dossier `bf67d3ea8a0e423522b7a80aa84f9a0f9143c4372146db3d3d0223b79f5dcb55`, pressure run `f3b12ba44a4f504224615b45fcb65543b0e72af574d900606446054be9e28930`. Early dossier `77fe1b0ed768b34b125b5fab689e93d4f6223b6067e9179de80ac8115454436a`.

From output/demo: `python -m http.server 4176 --bind 0.0.0.0`. Cloud Chromium via `coderabbit-agent-browser open http://localhost:4176/`, reload and DOM evaluation: expanded pressure strata, scenario delta and earlier cutoff, observed unavailable CI and withheld baseline, no horizontal viewport overflow. Static SSR with test stylesheet, not an authenticated runtime. No production build, full monorepo, hosted, provider or predictive validation.

**Live forecasting: NO-GO unless separately authorized and validated.**

**Production release: NO-GO unless separately authorized and validated.**
