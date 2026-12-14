<!-- coderabbit-ai-generated:v1 -->

# WP018 · TRACK 10 TEST EVIDENCE

## MAX-DIGITAL-TWINS · TESTED_SYNTHETIC

6 focused passes. Both sports: identities, version sequence, player team, 22/10 slots, simulation fingerprints, seed-independent history, gaps unavailable. Two endpoint cases cover unauthorized origins, session, entitlement, resource/seed, customer and expiry. Browser additionally exercised actual canvas movement, angles, playback, mock unavailable context and provenance.

From repository root (Node 24.21.0, Vitest 5.0.5, inherited lockfile):

```sh
node_modules/.bin/vitest run --maxWorkers=2 apps/worker/test/sports-twins.test.ts
npm run typecheck -w @portal/worker
npm run typecheck -w @portal/pages
```

Final shared run 27 passed, 0 failed, 0 skipped in isolated D1. Both type checks passed. Test names start with the track number. Subsets are partitions, not additional suites. No provider calls.

Authenticated cloud Chromium, registered localhost:4181 Preview. Run `TWIN_SCREENSHOTS="$WORKSPACE_ROOT/output" node tests/integration/sports-twins.browser.mjs` after local sign-in. One journey passed. Verified canvas pixel changes during three play/pause cycles and camera changes, seed selection, NBA seek to last state, historical provenance, saved window comparison, Research Desk access, 390px viewport width, unavailable canvas and reload recovery. Screenshots wp018-{nfl,nba,overhead,history,season,mobile}.png. No desktop browser.