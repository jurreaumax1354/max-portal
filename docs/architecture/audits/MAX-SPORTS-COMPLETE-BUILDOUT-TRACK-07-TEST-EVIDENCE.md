<!-- coderabbit-ai-generated:v1 -->

# MAX-SPORTS · Track 07 Test Evidence

**MAX-GAME-CENTER · WP017B / 018B / 019B / 022** | Owner: track 07. Source: `apps/pages/src/pages/sports/ResearchDesk.tsx and research-desk.css; services/sports-data/studio/workspace.ts`.

**3 focused cases passed**, zero final failures or skips, selected by title prefix `07` in apps/worker/test/sports-studio.test.ts. One exact-reference round trip per league plus cross-sport evaluation and unsynchronized event rejection. Shared integration builds the app and reopens both saved examples. Browser evidence below.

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

Synthetic offline scope only. WP013 missing continuation: NOT ASSESSED. Live forecasting and production release: NO-GO pending separate authorization and validation.
