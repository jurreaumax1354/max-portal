<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 07 TEST EVIDENCE

## MAX-GAME-CENTER · TESTED_SYNTHETIC

2 focused passes. Both sport windows reproduce the saved reference and change with the time restriction. Browser journey saves a window, excludes a rival, compares support, opens monitor and original desk.

From repository root (Node 24.21.0, Vitest 5.0.5, inherited lockfile):

```sh
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-twins.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
```

Final shared run 27 passed, 0 failed, 0 skipped in isolated D1. Both type checks passed. Test names start with the track number. Subsets are partitions, not additional suites. No provider calls.

Authenticated cloud Chromium, registered localhost:4181 Preview. Run `TWIN_SCREENSHOTS="$WORKSPACE_ROOT/output" node tests/integration/sports-twins.browser.mjs` after local sign-in. One journey passed. Verified canvas pixel changes during three play/pause cycles and camera changes, seed selection, NBA seek to last state, historical provenance, saved window comparison, Research Desk access, 390px viewport width, unavailable canvas and reload recovery. Screenshots wp018-{nfl,nba,overhead,history,season,mobile}.png. No desktop browser.